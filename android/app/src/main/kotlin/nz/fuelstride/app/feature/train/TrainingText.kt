@file:Suppress("TooManyFunctions")

package nz.fuelstride.app.feature.train

import java.time.Instant
import java.time.LocalDate
import java.time.ZoneId
import java.time.format.DateTimeFormatter
import java.time.format.DateTimeParseException
import java.util.Locale
import nz.fuelstride.core.formatDate
import nz.fuelstride.core.formatDistance
import nz.fuelstride.core.formatDuration
import nz.fuelstride.core.formatDurationSpoken
import nz.fuelstride.core.model.ErrorCode
import nz.fuelstride.core.model.GoalKind
import nz.fuelstride.core.model.MealSlot
import nz.fuelstride.core.model.SourceId
import nz.fuelstride.core.model.Sport
import nz.fuelstride.core.model.Workout
import nz.fuelstride.core.model.WorkoutIntensity
import nz.fuelstride.core.model.WorkoutStep

private val DateTimeDisplay: DateTimeFormatter = DateTimeFormatter.ofPattern("dd/MM/yyyy HH:mm", Locale.ROOT)

/** The display name of a source, matching the attributions in docs/ARCHITECTURE.md §5. */
internal fun sourceLabel(source: SourceId): String = when (source) {
    SourceId.APPLE_HEALTH -> "Apple Health"
    SourceId.HEALTH_CONNECT -> "Health Connect"
    SourceId.STRAVA -> "Strava"
    SourceId.GARMIN -> "Garmin"
    SourceId.OURA -> "Oura"
    SourceId.WHOOP -> "WHOOP"
    SourceId.POLAR -> "Polar"
    SourceId.WITHINGS -> "Withings"
    SourceId.GOOGLE_HEALTH -> "Google Health"
    SourceId.FILE_IMPORT -> "File import"
    SourceId.MANUAL -> "Manual entry"
}

/** The source attribution shown next to a workout in history. */
internal fun sourceAttribution(workout: Workout): String {
    val source = sourceLabel(workout.source)
    val origin = workout.originApp?.trim().orEmpty()
    return when {
        origin.isEmpty() || origin.equals(source, ignoreCase = true) -> source
        else -> "$source · $origin"
    }
}

@Suppress("CyclomaticComplexMethod")
internal fun sportLabel(sport: Sport): String = when (sport) {
    Sport.RUN -> "Run"
    Sport.TRAIL_RUN -> "Trail run"
    Sport.RIDE -> "Ride"
    Sport.VIRTUAL_RIDE -> "Virtual ride"
    Sport.SWIM -> "Swim"
    Sport.OPEN_WATER_SWIM -> "Open water swim"
    Sport.WALK -> "Walk"
    Sport.HIKE -> "Hike"
    Sport.ROW -> "Row"
    Sport.STRENGTH -> "Strength"
    Sport.YOGA -> "Yoga"
    Sport.PILATES -> "Pilates"
    Sport.HIIT -> "HIIT"
    Sport.SKI -> "Ski"
    Sport.PADDLE -> "Paddle"
    Sport.TEAM_SPORT -> "Team sport"
    Sport.OTHER -> "Workout"
}

internal fun intensityLabel(intensity: WorkoutIntensity): String = when (intensity) {
    WorkoutIntensity.RECOVERY -> "Recovery"
    WorkoutIntensity.EASY -> "Easy"
    WorkoutIntensity.STEADY -> "Steady"
    WorkoutIntensity.TEMPO -> "Tempo"
    WorkoutIntensity.THRESHOLD -> "Threshold"
    WorkoutIntensity.VO2 -> "VO2"
    WorkoutIntensity.STRENGTH -> "Strength"
}

internal fun goalKindLabel(kind: GoalKind): String = when (kind) {
    GoalKind.EVENT -> "Event"
    GoalKind.WEIGHT -> "Weight"
    GoalKind.PERFORMANCE -> "Performance"
    GoalKind.GENERAL_FITNESS -> "General fitness"
    GoalKind.STRENGTH -> "Strength"
}

internal fun mealSlotLabel(slot: MealSlot): String = when (slot) {
    MealSlot.BREAKFAST -> "Breakfast"
    MealSlot.LUNCH -> "Lunch"
    MealSlot.DINNER -> "Dinner"
    MealSlot.SNACK -> "Snack"
}

internal fun stepSummary(step: WorkoutStep, spoken: Boolean = false): String {
    val repeats = step.repeats
    val parts = buildList {
        val description = if (repeats != null && repeats > 1) {
            "$repeats × ${step.description}"
        } else {
            step.description
        }
        add(description)
        step.durationMin?.let { add(formatMinutes(it, spoken)) }
        step.distanceM?.let { add(formatDistance(it)) }
        step.target?.let { add(it) }
    }
    return parts.joinToString(" · ")
}

private fun formatMinutes(minutes: Double, spoken: Boolean): String {
    val seconds = minutes * SECONDS_PER_MINUTE
    return if (spoken) formatDurationSpoken(seconds) else formatDuration(seconds)
}

internal fun formatDateTime(iso: String, zone: ZoneId): String = try {
    Instant.parse(iso).atZone(zone).format(DateTimeDisplay)
} catch (e: DateTimeParseException) {
    iso
}

internal fun formatDateLabel(date: LocalDate): String = formatDate(date.toString())

internal fun formatWorkoutTime(iso: String, zone: ZoneId): String = try {
    Instant.parse(iso).atZone(zone).format(DateTimeFormatter.ofPattern("HH:mm", Locale.ROOT))
} catch (e: DateTimeParseException) {
    ""
}

internal fun parseLocalDate(value: String): LocalDate? = try {
    LocalDate.parse(value)
} catch (e: DateTimeParseException) {
    null
}

internal fun workoutLocalDate(workout: Workout, zone: ZoneId): LocalDate? = try {
    Instant.parse(workout.startTime).atZone(zone).toLocalDate()
} catch (e: DateTimeParseException) {
    null
}

private const val SECONDS_PER_MINUTE: Double = 60.0

/** Maps an API error code to plain words for the person, with no jargon. */
internal fun errorMessage(code: ErrorCode?, fallback: String?): String = when (code) {
    ErrorCode.CONSENT_REQUIRED -> "Turn on AI processing in Settings to generate a plan."
    ErrorCode.FEATURE_UNAVAILABLE -> "Plan generation isn't available right now."
    ErrorCode.UNAUTHORIZED -> "Sign in to continue."
    ErrorCode.FORBIDDEN -> "You don't have access to that."
    ErrorCode.RATE_LIMITED -> "Too many requests. Try again in a minute."
    ErrorCode.NOT_FOUND -> "That item could not be found."
    else -> fallback?.takeIf { it.isNotBlank() } ?: "Something went wrong. Try again."
}

internal const val OFFLINE_MESSAGE: String = "You're offline. Connect to the internet and try again."

internal fun formatLoad(value: Double): String =
    java.text.NumberFormat.getIntegerInstance(Locale.forLanguageTag("en-NZ")).format(Math.round(value))
