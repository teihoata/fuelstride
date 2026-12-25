package nz.fuelstride.app.feature.today

import java.time.Instant
import java.time.ZoneId
import java.time.format.DateTimeParseException
import kotlin.math.roundToInt
import nz.fuelstride.app.feature.train.mealSlotLabel
import nz.fuelstride.core.formatFluid
import nz.fuelstride.core.model.RefuelEffort
import nz.fuelstride.core.model.RefuelGuidance
import nz.fuelstride.core.model.RefuelMeal
import nz.fuelstride.core.model.Sport

/** Where the refuel card's second action goes. */
internal enum class RefuelStep { OPEN_FUEL, ASK_COACH }

internal data class RefuelAmountsUi(val carbsG: Int, val proteinG: Int, val fluid: String)

/** What to eat and drink after today's workout, as the card says it. */
internal data class RefuelUi(
    val eyebrow: String,
    /** Null after a light session, which the next meal covers. */
    val amounts: RefuelAmountsUi?,
    val reason: String,
    val mealLine: String?,
    val weightLine: String?,
    val step: RefuelStep
)

private const val MINUTES_PER_HOUR: Int = 60
private const val NOON: Int = 12

private fun instantOrNull(value: String): Instant? = try {
    Instant.parse(value)
} catch (e: DateTimeParseException) {
    null
}

/** When the guidance stops applying, or null if it cannot be read. */
internal fun RefuelGuidance.eatByInstant(): Instant? = instantOrNull(eatBy)

/**
 * The card for [guidance], or null once its window has passed or the person said they have eaten
 * since the workout. A saved copy read offline goes by the same rules.
 */
internal fun refuelUi(guidance: RefuelGuidance?, now: Instant, eatenAt: Instant?, zone: ZoneId): RefuelUi? {
    val finished = guidance?.finishedAt?.let(::instantOrNull)
    val eatBy = guidance?.eatByInstant()
    return when {
        guidance == null || finished == null || eatBy == null -> null
        !now.isBefore(eatBy) || eatenAt?.isAfter(finished) == true -> null
        else -> card(guidance, eatBy, zone)
    }
}

private fun card(guidance: RefuelGuidance, eatBy: Instant, zone: ZoneId): RefuelUi {
    val amounts = guidance.amounts
    val again = if (guidance.anotherSessionToday) " You train again today, so eat soon." else ""
    return RefuelUi(
        eyebrow = if (amounts == null) "Refuel" else "Eat by ${clockTime(eatBy, zone)}",
        amounts = amounts?.let {
            RefuelAmountsUi(it.carbsG.roundToInt(), it.proteinG.roundToInt(), formatFluid(it.fluidMl))
        },
        reason = "After your ${sessionLabel(guidance)}.$again",
        mealLine = mealLine(guidance),
        weightLine = "Based on a typical weight. Add yours in Settings."
            .takeIf { amounts != null && !guidance.weightKnown },
        step = if (guidance.nextMealCovers || amounts == null) RefuelStep.OPEN_FUEL else RefuelStep.ASK_COACH
    )
}

private fun mealLine(guidance: RefuelGuidance): String? {
    val meal = guidance.nextMeal
    return when {
        meal == null -> "No planned meal in time. The coach can suggest something.".takeIf { guidance.amounts != null }

        guidance.amounts == null -> "Next: ${mealSlotLabel(meal.slot).lowercase()}, ${portion(meal)}."

        guidance.nextMealCovers -> "${mealSlotLabel(meal.slot)} covers it: ${portion(meal)}."

        else ->
            "${mealSlotLabel(meal.slot)} falls short: ${portion(meal)} has ${meal.carbsG.roundToInt()} g carbs " +
                "and ${meal.proteinG.roundToInt()} g protein."
    }
}

private fun portion(meal: RefuelMeal): String {
    val servings = meal.servings
    val count = if (servings % 1.0 == 0.0) servings.toInt().toString() else servings.toString()
    return if (servings == 1.0) meal.title else "$count servings of ${meal.title}"
}

private fun clockTime(instant: Instant, zone: ZoneId): String {
    val time = instant.atZone(zone).toLocalTime()
    val hour = if (time.hour % NOON == 0) NOON else time.hour % NOON
    return "$hour:${time.minute.toString().padStart(2, '0')} ${if (time.hour < NOON) "am" else "pm"}"
}

/** "hard 52 min run": the length and effort the amounts come from. */
private fun sessionLabel(guidance: RefuelGuidance): String {
    val total = guidance.durationMin.roundToInt()
    val hours = total / MINUTES_PER_HOUR
    val minutes = total % MINUTES_PER_HOUR
    val length = listOfNotNull("$hours h".takeIf { hours > 0 }, "$minutes min".takeIf { minutes > 0 || hours == 0 })
        .joinToString(" ")
    val effort = when (guidance.effort) {
        RefuelEffort.EASY -> "easy "
        RefuelEffort.MODERATE -> ""
        RefuelEffort.HARD -> "hard "
    }
    return "$effort$length ${sessionNoun(guidance.sport)}"
}

@Suppress("CyclomaticComplexMethod")
private fun sessionNoun(sport: Sport): String = when (sport) {
    Sport.RUN, Sport.TRAIL_RUN -> "run"
    Sport.RIDE, Sport.VIRTUAL_RIDE -> "ride"
    Sport.SWIM, Sport.OPEN_WATER_SWIM -> "swim"
    Sport.WALK -> "walk"
    Sport.HIKE -> "hike"
    Sport.ROW -> "row"
    Sport.STRENGTH -> "strength session"
    Sport.YOGA -> "yoga session"
    Sport.PILATES -> "Pilates session"
    Sport.HIIT -> "HIIT session"
    Sport.SKI -> "ski"
    Sport.PADDLE -> "paddle"
    Sport.TEAM_SPORT -> "game"
    Sport.OTHER -> "workout"
}
