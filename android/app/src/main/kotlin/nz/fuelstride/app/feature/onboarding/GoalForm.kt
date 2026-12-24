@file:Suppress("MagicNumber", "TooManyFunctions")

package nz.fuelstride.app.feature.onboarding

import java.time.Instant
import java.time.LocalDate
import java.time.ZoneOffset
import nz.fuelstride.core.model.Goal
import nz.fuelstride.core.model.GoalAvailability
import nz.fuelstride.core.model.GoalClearableField
import nz.fuelstride.core.model.GoalCreateBody
import nz.fuelstride.core.model.GoalKind
import nz.fuelstride.core.model.GoalUpdateBody
import nz.fuelstride.core.model.Sport

/** The goal form's rules, shared by onboarding and changing the goal later. */

private const val MIN_MINUTES: Int = 10
private const val MAX_MINUTES: Int = 300

private fun GoalUiState.kind(): GoalKind = GoalKind.entries[kindIndex.coerceIn(GoalKind.entries.indices)]

private fun GoalUiState.sport(): Sport? = if (sportIndex == 0) null else Sport.entries.getOrNull(sportIndex - 1)

private fun GoalUiState.targetDate(): LocalDate? = targetDateMillis?.let { millis ->
    Instant.ofEpochMilli(millis).atZone(ZoneOffset.UTC).toLocalDate()
}

private fun GoalUiState.availability(): GoalAvailability {
    val minutes = minutesPerDay.trim().toIntOrNull() ?: 0
    return GoalAvailability(
        daysPerWeek = selectedDays.size,
        minutesPerDay = WeekdayLabels.indices.map { day -> if (day in selectedDays) minutes else 0 }
    )
}

/**
 * The form with its errors filled in. Over a [saved] goal only what has changed is checked, so a
 * date that has passed or a length set elsewhere does not block another change.
 */
internal fun validateGoal(current: GoalUiState, today: LocalDate, saved: GoalUiState? = null): GoalUiState {
    val sameDays = saved != null && current.selectedDays == saved.selectedDays
    return current.copy(
        titleError = if (current.title == saved?.title) null else titleError(current.title.trim()),
        daysError = if (!sameDays && current.selectedDays.isEmpty()) "Pick at least one day a week." else null,
        minutesError = if (sameDays && current.minutesPerDay == saved.minutesPerDay) {
            null
        } else {
            minutesError(current.minutesPerDay)
        },
        targetDateError = if (saved != null && current.targetDateMillis == saved.targetDateMillis) {
            null
        } else {
            targetDateError(current.targetDate(), today)
        }
    )
}

private fun titleError(title: String): String? = when {
    title.length < 2 -> "Give your goal a short title."
    title.length > 80 -> "Keep the title under 80 characters."
    else -> null
}

private fun minutesError(text: String): String? {
    val minutes = text.trim().toIntOrNull()
    return if (minutes == null || minutes !in MIN_MINUTES..MAX_MINUTES) {
        "Enter minutes per day between $MIN_MINUTES and $MAX_MINUTES."
    } else {
        null
    }
}

private fun targetDateError(date: LocalDate?, today: LocalDate): String? =
    if (date != null && !date.isAfter(today)) "Choose a date in the future." else null

internal fun GoalUiState.hasErrors(): Boolean =
    listOf(titleError, daysError, minutesError, targetDateError).any { it != null }

internal fun goalCreateBody(form: GoalUiState): GoalCreateBody = GoalCreateBody(
    kind = form.kind(),
    title = form.title.trim(),
    sport = form.sport(),
    targetDate = form.targetDate()?.toString(),
    availability = form.availability(),
    constraints = emptyList()
)

/** The form filled in from a saved goal. */
internal fun goalFormState(goal: Goal): GoalUiState {
    val days = goal.availability.minutesPerDay.indices.filter { goal.availability.minutesPerDay[it] > 0 }.toSet()
    return GoalUiState(
        kindIndex = goal.kind.ordinal,
        title = goal.title,
        sportIndex = goal.sport?.let { it.ordinal + 1 } ?: 0,
        targetDateMillis = goal.targetDate?.let {
            LocalDate.parse(it).atStartOfDay(ZoneOffset.UTC).toInstant().toEpochMilli()
        },
        selectedDays = days,
        minutesPerDay = goal.availability.minutesPerDay.firstOrNull { it > 0 }?.toString() ?: ""
    )
}

/** Only what [form] changes from the saved [goal], or null when nothing does. */
internal fun goalChanges(goal: Goal, form: GoalUiState, keepsTargetValue: Boolean): GoalUpdateBody? {
    val saved = goalFormState(goal)
    val kind = form.kind().takeIf { it != goal.kind }
    val sport = form.sport()
    val date = form.targetDate()?.toString()
    val clear = buildList {
        if (sport == null && goal.sport != null) add(GoalClearableField.SPORT)
        if (date == null && goal.targetDate != null) add(GoalClearableField.TARGET_DATE)
        // A change of kind drops the target value on the server.
        if (!keepsTargetValue && kind == null && goal.targetValue != null) add(GoalClearableField.TARGET_VALUE)
    }
    val availabilityChanged = form.selectedDays != saved.selectedDays || form.minutesPerDay != saved.minutesPerDay
    val body = GoalUpdateBody(
        kind = kind,
        title = form.title.trim().takeIf { form.title != saved.title && it != goal.title },
        sport = sport.takeIf { it != goal.sport },
        targetDate = date.takeIf { it != goal.targetDate },
        availability = if (availabilityChanged) form.availability() else null,
        clear = clear.ifEmpty { null }
    )
    return body.takeIf { it != GoalUpdateBody() }
}

/** Says what the one minutes field cannot show: saved days that differ from each other. */
internal fun availabilityNote(goal: Goal): String? {
    val minutes = goal.availability.minutesPerDay
    if (minutes.filter { it > 0 }.toSet().size <= 1) return null
    val days = WeekdayLabels.zip(minutes).filter { it.second > 0 }.joinToString { "${it.first} ${it.second} min" }
    return "Saved days differ: $days. They stay as they are unless you change the days or minutes."
}
