package nz.fuelstride.core

import nz.fuelstride.core.model.DayType
import nz.fuelstride.core.model.ErrorCode
import nz.fuelstride.core.model.PlannedWorkout
import nz.fuelstride.core.model.PlannedWorkoutStatus
import nz.fuelstride.core.model.TrainingPlan
import nz.fuelstride.core.model.WorkoutIntensity
import nz.fuelstride.core.repository.Loadable

/** A session this long or longer makes the day a long day, as on the server. */
private const val LONG_SESSION_MIN: Double = 90.0

/** Readiness below this on a hard day changes what the statement says. */
private const val LOW_READINESS: Int = 50

/** A plan marks a race by its title; it has no intensity of its own. */
private val RACE: Regex = Regex("\\brace\\b", RegexOption.IGNORE_CASE)

private val HARD_INTENSITIES: Set<WorkoutIntensity> = setOf(
    WorkoutIntensity.TEMPO,
    WorkoutIntensity.THRESHOLD,
    WorkoutIntensity.VO2,
    WorkoutIntensity.STRENGTH
)

/**
 * The kind of day Today shows (docs/DESIGN_LANGUAGE.md §9.1). Today's planned session decides:
 * 90 minutes or more is long, threshold and interval work, a race, tempo and strength are hard.
 * With no session the fuel day type [targetDayType] does, and a day inside a plan with neither is
 * rest. Without a plan there are no rest days, so a fuel target of rest says nothing.
 */
public fun todayDayType(targetDayType: DayType?, planned: PlannedWorkout?, hasPlan: Boolean): DayType? {
    val session = planned?.takeUnless {
        it.status == PlannedWorkoutStatus.SKIPPED || it.status == PlannedWorkoutStatus.MOVED
    }
    return when {
        session == null && hasPlan -> targetDayType ?: DayType.REST
        session == null -> targetDayType?.takeUnless { it == DayType.REST }
        session.durationMin >= LONG_SESSION_MIN -> DayType.LONG
        session.intensity in HARD_INTENSITIES || RACE.containsMatchIn(session.title) -> DayType.HARD
        else -> DayType.EASY
    }
}

/** What the refuel card is saying: nothing, amounts to eat, or that the next meal covers it. */
public enum class RefuelStage { NONE, AMOUNTS, NEXT_MEAL }

/**
 * Whether today's training is done: a session marked done, or any finished workout, planned or
 * not. A session still to come today means it is not.
 */
public fun isTodayDone(plannedToday: List<PlannedWorkout>, hasFinishedWorkout: Boolean): Boolean =
    plannedToday.none { it.status == PlannedWorkoutStatus.PLANNED } &&
        (hasFinishedWorkout || plannedToday.any { it.status == PlannedWorkoutStatus.DONE })

/**
 * The headline on Today (docs/DESIGN_LANGUAGE.md §9.1), shared with iOS as one table where the
 * first match wins. A long day counts as hard. Rest only reads as rest inside an active plan.
 */
public fun todayStatement(
    doneToday: Boolean,
    dayType: DayType?,
    hasPlan: Boolean,
    readiness: Int?,
    refuel: RefuelStage = RefuelStage.NONE
): String {
    val hard = dayType == DayType.HARD || dayType == DayType.LONG
    return when {
        refuel == RefuelStage.AMOUNTS -> "Done. Refuel."
        refuel == RefuelStage.NEXT_MEAL -> "Done. Eat as usual."
        doneToday -> "Done. Recover well."
        dayType == DayType.REST && hasPlan -> "Rest. You earned it."
        hard && readiness != null && readiness < LOW_READINESS -> "Hard day planned. Go by feel."
        hard -> "Hard day. Eat for it."
        dayType == DayType.EASY -> "Easy day. Keep it easy."
        !hasPlan -> "No plan yet. Set a goal."
        else -> "Ready when you are."
    }
}

/** True once the server has said there is no active plan: not while loading, offline or failing. */
public fun Loadable<TrainingPlan>.isNoPlan(): Boolean =
    this is Loadable.Empty || (this is Loadable.Error && code == ErrorCode.NOT_FOUND)
