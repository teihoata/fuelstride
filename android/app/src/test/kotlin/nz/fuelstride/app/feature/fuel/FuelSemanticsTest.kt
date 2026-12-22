package nz.fuelstride.app.feature.fuel

import androidx.compose.ui.semantics.SemanticsProperties
import androidx.compose.ui.test.SemanticsMatcher
import androidx.compose.ui.test.assert
import androidx.compose.ui.test.assertContentDescriptionEquals
import androidx.compose.ui.test.assertHasClickAction
import androidx.compose.ui.test.assertHeightIsAtLeast
import androidx.compose.ui.test.assertWidthIsAtLeast
import androidx.compose.ui.test.hasText
import androidx.compose.ui.test.junit4.v2.createComposeRule
import androidx.compose.ui.test.onNodeWithContentDescription
import androidx.compose.ui.test.onNodeWithTag
import androidx.compose.ui.test.performClick
import androidx.compose.ui.test.performScrollTo
import androidx.compose.ui.unit.dp
import androidx.test.ext.junit.runners.AndroidJUnit4
import nz.fuelstride.core.model.EnergyUnit
import nz.fuelstride.design.FuelstrideTheme
import org.junit.Assert.assertEquals
import org.junit.Rule
import org.junit.Test
import org.junit.runner.RunWith
import org.robolectric.annotation.Config

@RunWith(AndroidJUnit4::class)
@Config(qualifiers = "w411dp-h891dp-xxhdpi")
class FuelSemanticsTest {
    @get:Rule
    val composeRule = createComposeRule()

    private val content = FuelContent(
        planId = "plan-1",
        weekStart = "2026-12-21",
        days = weekDates("2026-12-21").map {
            FuelDay(it, dayLabel(it), dayOfMonthLabel(it), hasMeals = it == "2026-12-21")
        },
        selectedDate = "2026-12-21",
        targets = sampleTargetsResponse.targets.first(),
        meals = listOf(
            MealCard(
                slot = nz.fuelstride.core.model.MealSlot.BREAKFAST,
                slotLabel = "Breakfast",
                recipeId = oatsRecipe.id,
                servings = 1.0,
                recipe = MealRecipe.Ready(oatsRecipe)
            )
        ),
        energyUnit = EnergyUnit.KJ
    )

    private fun show(actions: FuelActions = FuelActions()) {
        composeRule.setContent {
            FuelstrideTheme(darkTheme = false, dynamicColor = false) {
                FuelScreen(FuelUiState.Content(content, isStale = false), null, actions)
            }
        }
    }

    @Test
    fun heroIsSummarisedInOneNodeThatTalkBackReachesFirst() {
        show()
        composeRule.onNodeWithTag(FUEL_HERO_TAG)
            .assertContentDescriptionEquals(
                "Hard day. Eat for it. Monday 21/12/2026. Target 11,500 kJ. " +
                    "Protein 135 g, carbohydrate 420 g, fat 95 g."
            )
            .assert(SemanticsMatcher.expectValue(SemanticsProperties.TraversalIndex, -1f))
    }

    @Test
    fun targetsShowFluidInLitres() {
        show()
        composeRule.onNode(hasText("Fibre 35 g · Fluid 3.0 L")).performScrollTo()
    }

    @Test
    fun showsAllFourDistinctMealsOfAFullDay() {
        val fullDay = content.copy(
            meals = sampleRecipes.mapIndexed { index, recipe ->
                val slots = listOf(
                    nz.fuelstride.core.model.MealSlot.BREAKFAST,
                    nz.fuelstride.core.model.MealSlot.LUNCH,
                    nz.fuelstride.core.model.MealSlot.DINNER,
                    nz.fuelstride.core.model.MealSlot.SNACK
                )
                val slot = slots[index]
                MealCard(
                    slot = slot,
                    slotLabel = mealSlotLabel(slot),
                    recipeId = recipe.id,
                    servings = 1.0,
                    recipe = MealRecipe.Ready(recipe)
                )
            }
        )
        composeRule.setContent {
            FuelstrideTheme(darkTheme = false, dynamicColor = false) {
                FuelScreen(FuelUiState.Content(fullDay, isStale = false), null, FuelActions())
            }
        }
        listOf(
            oatsRecipe.title,
            toastRecipe.title,
            dinnerRecipe.title,
            snackRecipe.title
        ).forEach { title ->
            composeRule.onNode(hasText(title)).performScrollTo()
        }
        composeRule.onNode(hasText("10m · 1 serving")).performScrollTo()
        composeRule.onNode(hasText("35m · 1 serving")).performScrollTo()
    }

    @Test
    fun actionsAreLargeEnoughToTouch() {
        show()
        listOf("Add week to grocery list", "Swap", "Mon 21, meals planned").forEach { label ->
            composeRule.onNodeWithContentDescription(label)
                .assertHasClickAction()
                .assertHeightIsAtLeast(48.dp)
                .assertWidthIsAtLeast(48.dp)
        }
    }

    @Test
    @Config(qualifiers = "w360dp-h800dp-xxhdpi")
    fun weekDaysAreAtLeast48DpOnASmallPhone() {
        show()
        composeRule.onNodeWithContentDescription("Mon 21, meals planned")
            .assertHeightIsAtLeast(48.dp)
            .assertWidthIsAtLeast(48.dp)
    }

    @Test
    fun swapAndRecipeKeepTheirActions() {
        val calls = mutableListOf<String>()
        show(
            FuelActions(
                onSwap = { date, slot -> calls += "swap $date $slot" },
                onOpenRecipe = { id, _ -> calls += "open $id" }
            )
        )
        composeRule.onNodeWithContentDescription("Swap").performScrollTo().performClick()
        composeRule.onNode(hasText(oatsRecipe.title)).performScrollTo().performClick()
        assertEquals(listOf("swap 2026-12-21 BREAKFAST", "open recipe-oats"), calls)
    }
}
