package nz.fuelstride.app.feature.fuel

import androidx.compose.runtime.Composable
import androidx.compose.runtime.getValue
import androidx.compose.runtime.mutableStateOf
import androidx.compose.runtime.setValue
import androidx.compose.ui.test.isDialog
import androidx.compose.ui.test.junit4.v2.createComposeRule
import androidx.compose.ui.test.onRoot
import androidx.test.ext.junit.runners.AndroidJUnit4
import com.github.takahirom.roborazzi.captureRoboImage
import nz.fuelstride.core.model.EnergyUnit
import nz.fuelstride.core.model.MealSlot
import nz.fuelstride.design.FuelstrideTheme
import org.junit.Rule
import org.junit.Test
import org.junit.runner.RunWith
import org.robolectric.RuntimeEnvironment
import org.robolectric.annotation.Config
import org.robolectric.annotation.GraphicsMode

private data class FuelShot(val name: String, val dialog: Boolean = false, val content: @Composable () -> Unit)

private val sampleContent = FuelContent(
    planId = "plan-1",
    weekStart = "2026-12-21",
    days = weekDates("2026-12-21").map { date ->
        FuelDay(
            date = date,
            dayLabel = dayLabel(date),
            dateLabel = dayOfMonthLabel(date),
            hasMeals = date == "2026-12-21" || date == "2026-12-22"
        )
    },
    selectedDate = "2026-12-21",
    targets = sampleTargetsResponse.targets.first(),
    meals = listOf(
        MealCard(
            slot = MealSlot.BREAKFAST,
            slotLabel = "Breakfast",
            recipeId = oatsRecipe.id,
            servings = 1.0,
            recipe = MealRecipe.Ready(oatsRecipe)
        ),
        MealCard(
            slot = MealSlot.LUNCH,
            slotLabel = "Lunch",
            recipeId = toastRecipe.id,
            servings = 1.0,
            recipe = MealRecipe.Ready(toastRecipe)
        ),
        MealCard(
            slot = MealSlot.DINNER,
            slotLabel = "Dinner",
            recipeId = dinnerRecipe.id,
            servings = 1.0,
            recipe = MealRecipe.Ready(dinnerRecipe)
        ),
        MealCard(
            slot = MealSlot.SNACK,
            slotLabel = "Snack",
            recipeId = snackRecipe.id,
            servings = 1.0,
            recipe = MealRecipe.Ready(snackRecipe)
        )
    ),
    energyUnit = EnergyUnit.KJ
)

private val swapBase = SwapUiState.Content(
    date = "2026-12-21",
    slot = MealSlot.BREAKFAST,
    slotLabel = "Breakfast",
    energyUnit = EnergyUnit.KJ,
    recipes = sampleRecipes,
    isStale = false
)

private val reviewState = GenerateWeekUiState.Review(
    proposal = sampleProposal(),
    plan = sampleMealPlan,
    weekStart = "2026-12-21",
    recipeTitles = mapOf(
        oatsRecipe.id to oatsRecipe.title,
        toastRecipe.id to toastRecipe.title,
        snackRecipe.id to snackRecipe.title,
        dinnerRecipe.id to dinnerRecipe.title
    ),
    recipeAisles = mapOf(
        oatsRecipe.id to coverAisles(oatsRecipe),
        toastRecipe.id to coverAisles(toastRecipe),
        snackRecipe.id to coverAisles(snackRecipe),
        dinnerRecipe.id to coverAisles(dinnerRecipe)
    )
)

private val preferencesState = GenerateWeekUiState.Preferences(
    summary = preferencesSummary(sampleMe.profile.dietary, sampleMe.profile.householdSize),
    weekStart = "2026-12-21",
    weekEnd = "2026-12-27"
)

private val twoWeeks = listOf(
    FuelWeek(sampleContent.planId, "This week"),
    FuelWeek("plan-2", "Next week")
)

private val allShots: List<FuelShot> = listOf(
    FuelShot("fuel-loading") { FuelScreen(FuelUiState.Loading, null, FuelActions()) },
    FuelShot("fuel-empty") { FuelScreen(FuelUiState.Empty, null, FuelActions()) },
    FuelShot("fuel-error") {
        FuelScreen(FuelUiState.Error("Server unavailable"), null, FuelActions())
    },
    FuelShot("fuel-offline") { FuelScreen(FuelUiState.Offline, null, FuelActions()) },
    FuelShot("fuel-content") {
        FuelScreen(FuelUiState.Content(sampleContent, isStale = false), null, FuelActions())
    },
    FuelShot("fuel-two-weeks") {
        FuelScreen(
            FuelUiState.Content(sampleContent.copy(weeks = twoWeeks), isStale = false),
            null,
            FuelActions()
        )
    },
    FuelShot("fuel-no-plan") {
        FuelScreen(
            FuelUiState.Content(
                sampleContent.copy(
                    selectedDate = "2026-12-22",
                    targets = sampleTargetsResponse.targets[1],
                    noPlan = true
                ),
                isStale = false
            ),
            null,
            FuelActions()
        )
    },
    FuelShot("fuel-rest-day") {
        FuelScreen(
            FuelUiState.Content(
                sampleContent.copy(selectedDate = "2026-12-22", targets = sampleTargetsResponse.targets[1]),
                isStale = false
            ),
            null,
            FuelActions()
        )
    },
    FuelShot("recipe-stale") {
        RecipeDetailScreen(
            RecipeDetailUiState.Content(
                recipe = oatsRecipe,
                servings = 2,
                energyUnit = EnergyUnit.KCAL,
                isStale = true
            ),
            RecipeDetailActions()
        )
    },
    FuelShot("fuel-stale") {
        FuelScreen(FuelUiState.Content(sampleContent, isStale = true), null, FuelActions())
    },
    FuelShot("fuel-content-message") {
        FuelScreen(
            FuelUiState.Content(
                sampleContent.copy(
                    groceryAction = GroceryAction.Success("Meal plan week of 21/12/2026"),
                    message = "Added this week to your grocery list."
                ),
                isStale = false
            ),
            null,
            FuelActions()
        )
    },
    FuelShot("fuel-recipe-unavailable") {
        FuelScreen(
            FuelUiState.Content(
                sampleContent.copy(
                    meals = sampleContent.meals.map { meal ->
                        meal.copy(recipe = MealRecipe.Unavailable("Recipe details aren't available right now."))
                    }
                ),
                isStale = false
            ),
            null,
            FuelActions()
        )
    },
    FuelShot("recipe-loading") { RecipeDetailScreen(RecipeDetailUiState.Loading, RecipeDetailActions()) },
    FuelShot("recipe-empty") { RecipeDetailScreen(RecipeDetailUiState.Empty, RecipeDetailActions()) },
    FuelShot("recipe-error") {
        RecipeDetailScreen(RecipeDetailUiState.Error("Recipe unavailable"), RecipeDetailActions())
    },
    FuelShot("recipe-offline") { RecipeDetailScreen(RecipeDetailUiState.Offline, RecipeDetailActions()) },
    FuelShot("recipe-content") {
        RecipeDetailScreen(
            RecipeDetailUiState.Content(
                recipe = oatsRecipe,
                servings = 4,
                energyUnit = EnergyUnit.KJ,
                isStale = false
            ),
            RecipeDetailActions()
        )
    },
    FuelShot("generate-loading") {
        GenerateWeekScreen(GenerateWeekUiState.LoadingPreferences, GenerateWeekActions())
    },
    FuelShot("generate-empty") { GenerateWeekScreen(GenerateWeekUiState.Empty, GenerateWeekActions()) },
    FuelShot("generate-error") {
        GenerateWeekScreen(GenerateWeekUiState.Error("Profile unavailable"), GenerateWeekActions())
    },
    FuelShot("generate-offline") { GenerateWeekScreen(GenerateWeekUiState.Offline, GenerateWeekActions()) },
    FuelShot("generate-preferences") { GenerateWeekScreen(preferencesState, GenerateWeekActions()) },
    FuelShot("generate-generating") {
        GenerateWeekScreen(GenerateWeekUiState.Generating("2026-12-21"), GenerateWeekActions())
    },
    FuelShot("generate-review") { GenerateWeekScreen(reviewState, GenerateWeekActions()) },
    FuelShot("generate-failed") {
        GenerateWeekScreen(
            GenerateWeekUiState.Failed("The week could not be generated. Try again."),
            GenerateWeekActions()
        )
    },
    FuelShot("generate-accepted") {
        GenerateWeekScreen(GenerateWeekUiState.Accepted("plan-1"), GenerateWeekActions())
    },
    FuelShot("generate-rejected") { GenerateWeekScreen(GenerateWeekUiState.Rejected, GenerateWeekActions()) },
    FuelShot("swap-loading", dialog = true) {
        FuelScreen(
            FuelUiState.Content(sampleContent, isStale = false),
            SwapUiState.Loading("2026-12-21", MealSlot.BREAKFAST, "Breakfast", EnergyUnit.KJ),
            FuelActions()
        )
    },
    FuelShot("swap-empty", dialog = true) {
        FuelScreen(
            FuelUiState.Content(sampleContent, isStale = false),
            SwapUiState.Empty("2026-12-21", MealSlot.BREAKFAST, "Breakfast", EnergyUnit.KJ),
            FuelActions()
        )
    },
    FuelShot("swap-error", dialog = true) {
        FuelScreen(
            FuelUiState.Content(sampleContent, isStale = false),
            SwapUiState.Error(
                "2026-12-21",
                MealSlot.BREAKFAST,
                "Breakfast",
                EnergyUnit.KJ,
                "Recipes unavailable"
            ),
            FuelActions()
        )
    },
    FuelShot("swap-offline", dialog = true) {
        FuelScreen(
            FuelUiState.Content(sampleContent, isStale = false),
            SwapUiState.Offline("2026-12-21", MealSlot.BREAKFAST, "Breakfast", EnergyUnit.KJ),
            FuelActions()
        )
    },
    FuelShot("swap-content", dialog = true) {
        FuelScreen(
            FuelUiState.Content(sampleContent, isStale = false),
            swapBase,
            FuelActions()
        )
    }
)

private val font200Shots = allShots.filter { shot ->
    shot.name in setOf("fuel-content", "fuel-two-weeks", "recipe-content", "generate-review")
}

@RunWith(AndroidJUnit4::class)
@GraphicsMode(GraphicsMode.Mode.NATIVE)
@Config(qualifiers = "w411dp-h891dp-xxhdpi")
class FuelScreenshotTest {
    @get:Rule
    val composeRule = createComposeRule()

    @Test
    fun lightScreenshots() {
        captureShots(allShots, dark = false, suffix = "light")
    }

    @Test
    fun darkScreenshots() {
        captureShots(allShots, dark = true, suffix = "dark")
    }

    @Test
    fun fontScale200Screenshots() {
        RuntimeEnvironment.setFontScale(2f)
        captureShots(font200Shots, dark = false, suffix = "font200")
    }

    /** The whole of the long screens, to see what is below the fold. */
    @Test
    @Config(qualifiers = "w411dp-h1900dp-xxhdpi")
    fun tallScreenshots() {
        captureShots(font200Shots.filter { it.name != "generate-review" }, dark = true, suffix = "tall")
    }

    private fun captureShots(shots: List<FuelShot>, dark: Boolean, suffix: String) {
        var current by mutableStateOf(shots.first())
        composeRule.setContent {
            FuelstrideTheme(darkTheme = dark, dynamicColor = false) {
                current.content()
            }
        }
        shots.forEach { shot ->
            composeRule.runOnIdle { current = shot }
            composeRule.waitForIdle()
            val target = if (shot.dialog) {
                composeRule.onNode(isDialog())
            } else {
                composeRule.onRoot()
            }
            target.captureRoboImage("src/test/screenshots/fuel-${shot.name}-$suffix.png")
        }
    }
}
