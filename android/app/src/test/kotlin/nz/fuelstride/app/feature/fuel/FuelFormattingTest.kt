package nz.fuelstride.app.feature.fuel

import kotlinx.serialization.json.JsonPrimitive
import nz.fuelstride.core.formatFluid
import nz.fuelstride.core.model.DayType
import nz.fuelstride.core.model.EnergyUnit
import nz.fuelstride.core.model.Ingredient
import nz.fuelstride.core.model.QuantityUnit
import nz.fuelstride.design.Aisle as CoverAisle
import org.junit.Assert.assertEquals
import org.junit.Assert.assertNotNull
import org.junit.Assert.assertNull
import org.junit.Assert.assertTrue
import org.junit.Test

class FuelFormattingTest {
    @Test
    fun findsTheMondayOfAWeek() {
        assertEquals("2026-12-21", mondayOf(testToday).toString())
        assertEquals("2026-12-21", mondayOf("2026-12-27".let { java.time.LocalDate.parse(it) }).toString())
        assertEquals("2026-12-28", mondayOf("2026-12-28".let { java.time.LocalDate.parse(it) }).toString())
    }

    @Test
    fun listsAWeekFromMondayToSunday() {
        assertEquals(
            listOf(
                "2026-12-21",
                "2026-12-22",
                "2026-12-23",
                "2026-12-24",
                "2026-12-25",
                "2026-12-26",
                "2026-12-27"
            ),
            weekDates("2026-12-21")
        )
        assertEquals("2026-12-27", weekEnd("2026-12-21"))
        assertEquals("21/12/2026 to 27/12/2026", weekRangeLabel("2026-12-21"))
        assertEquals("Meal plan week of 21/12/2026", groceryListTitle("2026-12-21"))
    }

    @Test
    fun formatsDayLabels() {
        assertEquals("Mon", dayLabel("2026-12-21"))
        assertEquals("Monday", dayTitle("2026-12-21"))
        assertEquals("21", dayOfMonthLabel("2026-12-21"))
        assertEquals("1", dayOfMonthLabel("2027-01-01"))
    }

    @Test
    fun formatsQuantitiesWithoutTrailingZeros() {
        assertEquals("80", formatQuantity(80.0))
        assertEquals("1.5", formatQuantity(1.5))
        assertEquals("3,000", formatQuantity(3000.0))
        assertEquals("2", formatQuantity(2.04))
        assertEquals("0.1", formatQuantity(0.06))
    }

    @Test
    fun formatsIngredientQuantitiesWithUnits() {
        assertEquals("80 g", formatIngredientQuantity(80.0, QuantityUnit.G))
        assertEquals("250 ml", formatIngredientQuantity(250.0, QuantityUnit.ML))
        assertEquals("2", formatIngredientQuantity(2.0, QuantityUnit.EACH))
        assertEquals("1 tsp", formatIngredientQuantity(1.0, QuantityUnit.TSP))
        assertEquals("2.5 tbsp", formatIngredientQuantity(2.5, QuantityUnit.TBSP))
        assertEquals("1.5 cup", formatIngredientQuantity(1.5, QuantityUnit.CUP))
    }

    @Test
    fun scalesIngredientQuantitiesByServings() {
        val oats = oatsRecipe.ingredients.first()
        assertEquals(160.0, scaledIngredientQuantity(oats, recipeServings = 2, selectedServings = 4), 0.0001)
        assertEquals(40.0, scaledIngredientQuantity(oats, recipeServings = 2, selectedServings = 1), 0.0001)
        assertEquals(120.0, scaledIngredientQuantity(oats, recipeServings = 2, selectedServings = 3), 0.0001)
    }

    @Test(expected = IllegalArgumentException::class)
    fun rejectsZeroRecipeServings() {
        val oats = Ingredient("Rolled oats", 80.0, QuantityUnit.G, 80.0, oatsRecipe.ingredients.first().category)
        scaledIngredientQuantity(oats, recipeServings = 0, selectedServings = 2)
    }

    @Test(expected = IllegalArgumentException::class)
    fun rejectsZeroSelectedServings() {
        val oats = Ingredient("Rolled oats", 80.0, QuantityUnit.G, 80.0, oatsRecipe.ingredients.first().category)
        scaledIngredientQuantity(oats, recipeServings = 2, selectedServings = 0)
    }

    @Test
    fun formatsMetricAmountsAndServings() {
        assertEquals("24 g", formatGrams(24.0))
        assertEquals("3.0 L", formatFluid(3000.0))
        assertEquals("1 serving", formatServings(1.0))
        assertEquals("2 servings", formatServings(2.0))
        assertEquals("1.5 servings", formatServings(1.5))
        assertEquals("10m", recipeTimeLabel(10.0))
        assertEquals("1h 5m", recipeTimeLabel(65.0))
        assertEquals("10 minutes", recipeTimeSpoken(10.0))
        assertEquals("1 hour 5 minutes", recipeTimeSpoken(65.0))
    }

    @Test
    fun formatsEnergyInTheChosenUnit() {
        assertEquals("2,600 kJ", formatRecipeEnergy(2600.0, EnergyUnit.KJ))
        assertEquals("621 kcal", formatRecipeEnergy(2600.0, EnergyUnit.KCAL))
    }

    @Test
    fun labelsMealSlotsAndDayTypes() {
        assertEquals("Breakfast", mealSlotLabel(nz.fuelstride.core.model.MealSlot.BREAKFAST))
        assertEquals("Lunch", mealSlotLabel(nz.fuelstride.core.model.MealSlot.LUNCH))
        assertEquals("Dinner", mealSlotLabel(nz.fuelstride.core.model.MealSlot.DINNER))
        assertEquals("Snack", mealSlotLabel(nz.fuelstride.core.model.MealSlot.SNACK))
        assertEquals("Rest day", dayTypeLabel(nz.fuelstride.core.model.DayType.REST))
        assertEquals("Easy day", dayTypeLabel(nz.fuelstride.core.model.DayType.EASY))
        assertEquals("Hard day", dayTypeLabel(nz.fuelstride.core.model.DayType.HARD))
        assertEquals("Long day", dayTypeLabel(nz.fuelstride.core.model.DayType.LONG))
        nz.fuelstride.core.model.DayType.entries.forEach { dayType ->
            assertTrue(dayTypeExplanation(dayType).isNotBlank())
        }
    }

    @Test
    fun buildsThePreferencesSummary() {
        val summary = preferencesSummary(sampleMe.profile.dietary, householdSize = 2)
        assertEquals("Vegetarian", summary.pattern)
        assertEquals("Peanuts, Sesame", summary.allergens)
        assertEquals("mushrooms", summary.dislikes)
        assertEquals("Confident", summary.cookingSkill)
        assertEquals(30, summary.maxWeeknightMinutes)
        assertEquals(2, summary.householdSize)
    }

    @Test
    fun showsNoneWhenThereAreNoAllergensOrDislikes() {
        val dietary = sampleMe.profile.dietary.copy(allergens = emptyList(), dislikes = emptyList())
        val summary = preferencesSummary(dietary, householdSize = 1)
        assertEquals("None", summary.allergens)
        assertEquals("None", summary.dislikes)
    }

    @Test
    fun decodesAMealPlanProposalPayload() {
        val decoded = decodeMealPlanPayload(encodePlanPayload(sampleMealPlan))
        assertNotNull(decoded)
        assertEquals("plan-1", decoded?.id)
        assertEquals(2, decoded?.days?.size)
    }

    @Test
    fun returnsNullForAnUnrelatedPayload() {
        assertNull(decodeMealPlanPayload(JsonPrimitive("not a meal plan")))
    }

    @Test
    fun dayStatementTakesTheFirstRuleThatMatches() {
        assertEquals("Hard day. Eat for it.", dayStatement(DayType.HARD, DayType.LONG))
        assertEquals("Rest day. Eat steady.", dayStatement(DayType.REST, DayType.LONG))
        assertEquals("No plan. Eat steady.", dayStatement(DayType.REST, DayType.LONG, noPlan = true))
        assertEquals("No plan", dayTypeLabel(DayType.REST, noPlan = true))
        assertEquals("Easy day", dayTypeLabel(DayType.EASY, noPlan = true))
        assertEquals("Long one tomorrow. Carbs tonight.", dayStatement(DayType.EASY, DayType.LONG))
        assertEquals("Long one tomorrow. Carbs tonight.", dayStatement(DayType.LONG, DayType.LONG))
        assertEquals("Long one tomorrow. Carbs tonight.", dayStatement(null, DayType.LONG))
        assertEquals("Fuel the work.", dayStatement(DayType.EASY, DayType.HARD))
        assertEquals("Fuel the work.", dayStatement(DayType.LONG, null))
        assertEquals("Fuel the work.", dayStatement(null, null))
    }

    @Test
    fun coverAislesAreTheThreeHeaviestIngredientsHeaviestFirst() {
        assertEquals(listOf(CoverAisle.DairyEggs, CoverAisle.Produce, CoverAisle.Pantry), coverAisles(oatsRecipe))
    }
}
