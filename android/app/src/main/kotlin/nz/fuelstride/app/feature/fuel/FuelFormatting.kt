@file:Suppress("TooManyFunctions")

package nz.fuelstride.app.feature.fuel

import java.text.NumberFormat
import java.time.LocalDate
import java.time.ZoneId
import java.time.format.TextStyle
import java.util.Locale
import kotlin.math.round
import kotlinx.serialization.json.JsonElement
import nz.fuelstride.core.formatDate
import nz.fuelstride.core.formatDuration
import nz.fuelstride.core.formatDurationSpoken
import nz.fuelstride.core.formatEnergy
import nz.fuelstride.core.model.Aisle
import nz.fuelstride.core.model.Allergen
import nz.fuelstride.core.model.CookingSkill
import nz.fuelstride.core.model.DayType
import nz.fuelstride.core.model.DietaryPattern
import nz.fuelstride.core.model.DietaryPrefs
import nz.fuelstride.core.model.EnergyUnit
import nz.fuelstride.core.model.FuelstrideJson
import nz.fuelstride.core.model.Ingredient
import nz.fuelstride.core.model.MealPlan
import nz.fuelstride.core.model.MealSlot
import nz.fuelstride.core.model.QuantityUnit
import nz.fuelstride.core.model.Recipe
import nz.fuelstride.design.Aisle as CoverAisle

internal val NewZealandZone: ZoneId = ZoneId.of("Pacific/Auckland")
private val NewZealandLocale: Locale = Locale.forLanguageTag("en-NZ")
private const val DAYS_IN_WEEK: Long = 7
private const val DECIMAL_FACTOR: Double = 10.0

/** The Monday of the week containing [date]. */
internal fun mondayOf(date: LocalDate): LocalDate = date.minusDays((date.dayOfWeek.value - 1).toLong())

/** What the week switcher calls a plan's week, seen from [today]. */
internal fun weekLabel(weekStart: String, today: LocalDate): String {
    val monday = mondayOf(LocalDate.parse(weekStart))
    val thisMonday = mondayOf(today)
    return when (monday) {
        thisMonday -> "This week"
        thisMonday.plusWeeks(1) -> "Next week"
        else -> "From ${formatDate(weekStart)}"
    }
}

/** The seven contract dates (`YYYY-MM-DD`) starting at [weekStart], Monday first. */
internal fun weekDates(weekStart: String): List<String> {
    val start = LocalDate.parse(weekStart)
    return (0 until DAYS_IN_WEEK).map { offset -> start.plusDays(offset).toString() }
}

/** The days a plan is shown for: an earlier week that started mid-week ends where the next begins. */
internal fun shownDates(plan: MealPlan, plans: List<MealPlan>): List<String> {
    val later = plans.map { it.weekStart }.filter { it > plan.weekStart }.minOrNull()
    return weekDates(plan.weekStart).filter { later == null || it < later }
}

/** The Sunday ending the week that starts at [weekStart]. */
internal fun weekEnd(weekStart: String): String = weekDates(weekStart).last()

/** A short weekday label for a contract date, for example `Mon`. */
internal fun dayLabel(date: String): String =
    LocalDate.parse(date).dayOfWeek.getDisplayName(TextStyle.SHORT, Locale.ENGLISH)

/** A full weekday label for a contract date, for example `Monday`. */
internal fun dayTitle(date: String): String =
    LocalDate.parse(date).dayOfWeek.getDisplayName(TextStyle.FULL, Locale.ENGLISH)

/** The two-digit day of month for a contract date, for example `21`. */
internal fun dayOfMonthLabel(date: String): String = LocalDate.parse(date).dayOfMonth.toString()

/** A human week range, for example `21/12/2026 to 27/12/2026`. */
internal fun weekRangeLabel(weekStart: String): String = "${formatDate(weekStart)} to ${formatDate(weekEnd(weekStart))}"

/** Title for a grocery list built from a meal plan week. */
internal fun groceryListTitle(weekStart: String): String = "Meal plan week of ${formatDate(weekStart)}"

/** A rounded, grouped quantity without trailing zeros: `80`, `1.5`, `3,000`. */
internal fun formatQuantity(value: Double): String {
    val rounded = round(value * DECIMAL_FACTOR) / DECIMAL_FACTOR
    val whole = rounded.compareTo(round(rounded)) == 0
    return if (whole) {
        NumberFormat.getIntegerInstance(NewZealandLocale).format(round(rounded).toLong())
    } else {
        String.format(Locale.ROOT, "%.1f", rounded)
    }
}

/** An ingredient quantity with its unit, for example `80 g`, `250 ml` or `2`. */
internal fun formatIngredientQuantity(quantity: Double, unit: QuantityUnit): String = when (unit) {
    QuantityUnit.G -> "${formatQuantity(quantity)} g"
    QuantityUnit.ML -> "${formatQuantity(quantity)} ml"
    QuantityUnit.EACH -> formatQuantity(quantity)
    QuantityUnit.TSP -> "${formatQuantity(quantity)} tsp"
    QuantityUnit.TBSP -> "${formatQuantity(quantity)} tbsp"
    QuantityUnit.CUP -> "${formatQuantity(quantity)} cup"
}

/** An ingredient quantity scaled from the recipe's base servings to the chosen servings. */
internal fun scaledIngredientQuantity(ingredient: Ingredient, recipeServings: Int, selectedServings: Int): Double {
    require(recipeServings > 0) { "Recipe servings must be positive" }
    require(selectedServings > 0) { "Selected servings must be positive" }
    return ingredient.quantity * selectedServings.toDouble() / recipeServings.toDouble()
}

/** Grams with the metric unit, for example `24 g`. */
internal fun formatGrams(grams: Double): String = "${formatQuantity(grams)} g"

/** Servings count with a singular or plural noun, for example `1 serving` or `2 servings`. */
internal fun formatServings(servings: Double): String {
    val label = if (round(servings * DECIMAL_FACTOR) == DECIMAL_FACTOR) "serving" else "servings"
    return "${formatQuantity(servings)} $label"
}

/** Energy in the person's chosen unit with the contract's en-NZ formatting. */
internal fun formatRecipeEnergy(kilojoules: Double, unit: EnergyUnit): String = formatEnergy(kilojoules, unit)

/** A recipe's time, in the same compact duration format as every other duration (`10m`). */
internal fun recipeTimeLabel(timeMin: Double): String = formatDuration(timeMin * SECONDS_PER_MINUTE)

/** [recipeTimeLabel] spelled out for TalkBack (`10 minutes`). */
internal fun recipeTimeSpoken(timeMin: Double): String = formatDurationSpoken(timeMin * SECONDS_PER_MINUTE)

private const val SECONDS_PER_MINUTE: Double = 60.0

/** A plain label for a meal slot. */
internal fun mealSlotLabel(slot: MealSlot): String = when (slot) {
    MealSlot.BREAKFAST -> "Breakfast"
    MealSlot.LUNCH -> "Lunch"
    MealSlot.DINNER -> "Dinner"
    MealSlot.SNACK -> "Snack"
}

/** A plain label for the day's training type. */
internal fun dayTypeLabel(dayType: DayType, noPlan: Boolean = false): String = when (dayType) {
    DayType.REST -> if (noPlan) "No plan" else "Rest day"
    DayType.EASY -> "Easy day"
    DayType.HARD -> "Hard day"
    DayType.LONG -> "Long day"
}

private const val REST_EXPLANATION = "No training planned today, so energy and carbohydrate targets stay at their base."
private const val NO_PLAN_EXPLANATION =
    "These are your base targets: resting energy, daily activity and any weight goal, with no training added."

/** Which weight the server works the targets from. */
internal const val WEIGHT_USED = "Uses your recent synced weight, or your profile weight if there is none."

/** Why the day's targets differ: plain, specific, and no medical claims. */
internal fun dayTypeExplanation(dayType: DayType, noPlan: Boolean = false): String = when (dayType) {
    DayType.REST -> if (noPlan) NO_PLAN_EXPLANATION else REST_EXPLANATION
    DayType.EASY -> "A lighter session today, with a small top-up of energy and carbohydrate."
    DayType.HARD -> "A hard session today, so energy and carbohydrate targets are raised."
    DayType.LONG -> "A long session today, so energy and carbohydrate targets are raised for the duration."
}

internal fun patternLabel(pattern: DietaryPattern): String = when (pattern) {
    DietaryPattern.OMNIVORE -> "Omnivore"
    DietaryPattern.VEGETARIAN -> "Vegetarian"
    DietaryPattern.VEGAN -> "Vegan"
    DietaryPattern.PESCATARIAN -> "Pescatarian"
}

internal fun allergenLabel(allergen: Allergen): String = when (allergen) {
    Allergen.GLUTEN -> "Gluten"
    Allergen.CRUSTACEANS -> "Crustaceans"
    Allergen.EGG -> "Egg"
    Allergen.FISH -> "Fish"
    Allergen.PEANUTS -> "Peanuts"
    Allergen.SOYBEANS -> "Soy"
    Allergen.MILK -> "Milk"
    Allergen.TREE_NUTS -> "Tree nuts"
    Allergen.SESAME -> "Sesame"
    Allergen.LUPIN -> "Lupin"
    Allergen.MOLLUSCS -> "Molluscs"
    Allergen.SULPHITES -> "Sulphites"
}

internal fun cookingSkillLabel(skill: CookingSkill): String = when (skill) {
    CookingSkill.BASIC -> "Basic"
    CookingSkill.CONFIDENT -> "Confident"
    CookingSkill.ADVANCED -> "Advanced"
}

/** The preferences shown before a week is generated. */
internal data class PreferencesSummary(
    val pattern: String,
    val allergens: String,
    val dislikes: String,
    val cookingSkill: String,
    val maxWeeknightMinutes: Int,
    val householdSize: Int
)

internal fun preferencesSummary(dietary: DietaryPrefs, householdSize: Int): PreferencesSummary = PreferencesSummary(
    pattern = patternLabel(dietary.pattern),
    allergens = if (dietary.allergens.isEmpty()) {
        "None"
    } else {
        dietary.allergens.joinToString(", ") { allergenLabel(it) }
    },
    dislikes = if (dietary.dislikes.isEmpty()) "None" else dietary.dislikes.joinToString(", "),
    cookingSkill = cookingSkillLabel(dietary.cookingSkill),
    maxWeeknightMinutes = dietary.maxWeeknightMinutes,
    householdSize = householdSize
)

/** Decodes a meal plan proposal payload, returning null when the payload is not a meal plan. */
internal fun decodeMealPlanPayload(payload: JsonElement): MealPlan? =
    runCatching { FuelstrideJson.decodeFromJsonElement(MealPlan.serializer(), payload) }.getOrNull()

/**
 * The hero's spoken headline for a day, first match wins (docs/DESIGN_LANGUAGE.md §9.3): a hard
 * day, a rest day, a long session tomorrow, otherwise the everyday line.
 */
internal fun dayStatement(today: DayType?, tomorrow: DayType?, noPlan: Boolean = false): String = when {
    today == DayType.HARD -> "Hard day. Eat for it."
    today == DayType.REST -> if (noPlan) "No plan. Eat steady." else "Rest day. Eat steady."
    tomorrow == DayType.LONG -> "Long one tomorrow. Carbs tonight."
    else -> "Fuel the work."
}

/** The aisles of a recipe's three heaviest ingredients, heaviest first, which colour its cover. */
internal fun coverAisles(recipe: Recipe): List<CoverAisle> =
    recipe.ingredients.sortedByDescending { it.grams }.take(COVER_COLOURS).map { coverAisle(it.category) }

private const val COVER_COLOURS = 3

private fun coverAisle(aisle: Aisle): CoverAisle = when (aisle) {
    Aisle.PRODUCE -> CoverAisle.Produce
    Aisle.BAKERY -> CoverAisle.Bakery
    Aisle.MEAT_SEAFOOD -> CoverAisle.MeatSeafood
    Aisle.DAIRY_EGGS -> CoverAisle.DairyEggs
    Aisle.CHILLED -> CoverAisle.Chilled
    Aisle.FROZEN -> CoverAisle.Frozen
    Aisle.PANTRY -> CoverAisle.Pantry
    Aisle.DRINKS -> CoverAisle.Drinks
    Aisle.HEALTH -> CoverAisle.Health
    Aisle.HOUSEHOLD -> CoverAisle.Household
    Aisle.OTHER -> CoverAisle.Other
}
