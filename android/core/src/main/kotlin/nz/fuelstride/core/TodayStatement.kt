package nz.fuelstride.core

import nz.fuelstride.core.model.DayType
import nz.fuelstride.core.model.PlannedWorkout
import nz.fuelstride.core.model.PlannedWorkoutStatus
import nz.fuelstride.core.model.WorkoutIntensity

/** A session this long or longer makes the day a long day, as on the server. */
private const val LONG_SESSION_MIN: Double = 90.0

/** Readiness below this on a hard day changes what the statement says. */
private const val LOW_READINESS: Int = 50

private val HARD_INTENSITIES: Set<WorkoutIntensity> = setOf(
    WorkoutIntensity.TEMPO,
    WorkoutIntensity.THRESHOLD,
    WorkoutIntensity.VO2,
    WorkoutIntensity.STRENGTH
)

/**
 * The kind of day Today shows. The server's nutrition [targetDayType] wins; without it the planned
 * workout is classified the way `packages/core` does it. A day with a plan and no session is rest.
 */
public fun todayDayType(targetDayType: DayType?, planned: PlannedWorkout?, hasPlan: Boolean): DayType? {
    if (targetDayType != null) return targetDayType
    val session = planned?.takeUnless {
        it.status == PlannedWorkoutStatus.SKIPPED || it.status == PlannedWorkoutStatus.MOVED
    }
    return when {
        session == null -> if (hasPlan) DayType.REST else null
        session.durationMin >= LONG_SESSION_MIN -> DayType.LONG
        session.intensity in HARD_INTENSITIES -> DayType.HARD
        else -> DayType.EASY
    }
}

/**
 * The headline on Today (docs/DESIGN_LANGUAGE.md §9.1), shared with iOS as one table where the
 * first match wins. A long day counts as hard. Rest only reads as rest inside an active plan.
 */
public fun todayStatement(doneToday: Boolean, dayType: DayType?, hasPlan: Boolean, readiness: Int?): String {
    val hard = dayType == DayType.HARD || dayType == DayType.LONG
    return when {
        doneToday -> "Done. Refuel."
        dayType == DayType.REST && hasPlan -> "Rest. You earned it."
        hard && readiness != null && readiness < LOW_READINESS -> "Hard day planned. Go by feel."
        hard -> "Hard day. Eat for it."
        dayType == DayType.EASY -> "Easy day. Keep it easy."
        !hasPlan -> "No plan yet. Set a goal."
        else -> "Ready when you are."
    }
}
