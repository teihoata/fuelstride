package nz.fuelstride.app.feature.train

import java.time.LocalDate
import java.time.format.TextStyle
import java.time.temporal.ChronoUnit
import java.util.Locale
import kotlin.math.roundToInt
import nz.fuelstride.core.model.PlannedWorkout
import nz.fuelstride.core.model.PlannedWorkoutStatus
import nz.fuelstride.core.model.Workout
import nz.fuelstride.core.model.WorkoutIntensity

private val NewZealand: Locale = Locale.forLanguageTag("en-NZ")

/** What the week's `LoadSkyline` draws: one bar height, letter and spoken description per day. */
internal data class SkylineWeek(
    val loads: List<Float>,
    val letters: List<String>,
    val descriptions: List<String>,
    val todayIndex: Int,
    val selectedIndex: Int
)

/**
 * The API has no load per planned session, so bar heights are minutes weighted by intensity (or the
 * minutes of completed workouts on a day with nothing planned). Only the minutes are ever spoken.
 */
internal fun skylineWeek(content: TrainContent, workoutDate: (Workout) -> LocalDate?): SkylineWeek {
    val days = content.weekDays.map { day ->
        val planned = content.plan?.weeks?.flatMap { it.days }.orEmpty().filter { it.date == day.date.toString() }
        val done = content.workouts.filter { workoutDate(it) == day.date }
        val load = if (planned.isNotEmpty()) {
            planned.sumOf { it.durationMin * intensityWeight(it.intensity) }
        } else {
            done.sumOf { it.durationS / SECONDS_IN_MINUTE }
        }
        load.toFloat() to describeDay(day.date, planned, done, day.date == content.today, content.plan == null)
    }
    val daysFromStart = ChronoUnit.DAYS.between(content.weekStart, content.today)
    return SkylineWeek(
        loads = days.map { it.first },
        letters = content.weekDays.map { it.date.dayOfWeek.getDisplayName(TextStyle.NARROW, NewZealand) },
        descriptions = days.map { it.second },
        todayIndex = daysFromStart.coerceIn(-1L, content.weekDays.size.toLong()).toInt(),
        selectedIndex = content.weekDays.indexOfFirst { it.isSelected }.coerceAtLeast(0)
    )
}

private fun describeDay(
    date: LocalDate,
    planned: List<PlannedWorkout>,
    done: List<Workout>,
    today: Boolean,
    noPlan: Boolean
): String {
    val name = date.dayOfWeek.getDisplayName(TextStyle.FULL, NewZealand)
    val sessions = when {
        planned.isNotEmpty() -> planned.joinToString(" and ") {
            "${it.title}, ${it.durationMin.roundToInt()} minutes, ${statusLabel(it.status).lowercase(NewZealand)}"
        }

        done.isNotEmpty() -> done.joinToString(" and ") {
            "${sportLabel(it.sport)}, ${(it.durationS / SECONDS_IN_MINUTE).roundToInt()} minutes, done"
        }

        else -> if (noPlan) "no plan" else "rest day"
    }
    return listOfNotNull(name, "today".takeIf { today }, sessions).joinToString(", ")
}

@Suppress("MagicNumber")
private fun intensityWeight(intensity: WorkoutIntensity): Double = when (intensity) {
    WorkoutIntensity.RECOVERY -> 0.5
    WorkoutIntensity.EASY -> 0.7
    WorkoutIntensity.STEADY -> 0.85
    WorkoutIntensity.STRENGTH -> 0.85
    WorkoutIntensity.TEMPO -> 1.0
    WorkoutIntensity.THRESHOLD -> 1.15
    WorkoutIntensity.VO2 -> 1.3
}

/** The heart-rate zone a session targets, for the colour of its intensity edge. */
@Suppress("MagicNumber")
internal fun intensityZone(intensity: WorkoutIntensity): Int = when (intensity) {
    WorkoutIntensity.RECOVERY -> 1
    WorkoutIntensity.EASY, WorkoutIntensity.STRENGTH -> 2
    WorkoutIntensity.STEADY, WorkoutIntensity.TEMPO -> 3
    WorkoutIntensity.THRESHOLD -> 4
    WorkoutIntensity.VO2 -> 5
}

/** The hero's spoken headline: "Week 3. Build." from the plan week's number and focus. */
internal fun weekStatement(content: TrainContent): String {
    val week = content.planWeek
    return when {
        content.plan == null -> "No plan yet."
        week == null -> "No plan this week."
        else -> "Week ${week.index}. ${week.focus.trim().trimEnd('.')}."
    }
}

internal fun weekEyebrow(content: TrainContent): String {
    val start = content.weekStart
    val end = start.plusDays(DAYS_AFTER_MONDAY)
    val range = "${shortDate(start)} – ${shortDate(end)}"
    val week = content.planWeek
    val total = content.plan?.weeks?.size
    return when {
        week != null && total != null -> "Week ${week.index} of $total · $range"
        start == mondayOf(content.today) -> "This week · $range"
        else -> range
    }
}

private fun shortDate(date: LocalDate): String = formatDateLabel(date).take(SHORT_DATE_LENGTH)

/** A session is waiting for Done or Skip only while it is still planned. */
internal fun PlannedWorkout.isOpen(): Boolean = status == PlannedWorkoutStatus.PLANNED

/** Above this font scale, rows that sit side by side stack instead. */
internal const val LARGE_FONT_SCALE: Float = 1.5f

private const val SECONDS_IN_MINUTE: Double = 60.0
private const val DAYS_AFTER_MONDAY: Long = 6
private const val SHORT_DATE_LENGTH: Int = 5
