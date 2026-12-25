package nz.fuelstride.app.feature.today

import androidx.compose.ui.semantics.SemanticsActions
import androidx.compose.ui.semantics.SemanticsNode
import androidx.compose.ui.semantics.SemanticsProperties
import androidx.compose.ui.semantics.getOrNull
import androidx.compose.ui.test.SemanticsMatcher
import androidx.compose.ui.test.assert
import androidx.compose.ui.test.assertContentDescriptionEquals
import androidx.compose.ui.test.assertIsNotEnabled
import androidx.compose.ui.test.isHeading
import androidx.compose.ui.test.junit4.v2.createComposeRule
import androidx.compose.ui.test.onAllNodesWithText
import androidx.compose.ui.test.onNodeWithContentDescription
import androidx.compose.ui.test.onNodeWithTag
import androidx.compose.ui.test.onNodeWithText
import androidx.compose.ui.test.performClick
import androidx.compose.ui.test.performScrollTo
import androidx.compose.ui.test.performTouchInput
import androidx.compose.ui.test.swipeUp
import androidx.test.ext.junit.runners.AndroidJUnit4
import nz.fuelstride.app.feature.train.SampleData
import nz.fuelstride.design.FuelstrideTheme
import org.junit.Assert.assertEquals
import org.junit.Assert.assertTrue
import org.junit.Rule
import org.junit.Test
import org.junit.runner.RunWith
import org.robolectric.annotation.Config

@RunWith(AndroidJUnit4::class)
@Config(qualifiers = "w411dp-h891dp-xxhdpi")
class TodaySemanticsTest {
    @get:Rule
    val composeRule = createComposeRule()

    private val events = mutableListOf<String>()

    private fun show(content: TodayContent = TodaySamples.hardDay) {
        composeRule.setContent {
            FuelstrideTheme(reduceMotion = true, reduceTransparency = true) {
                TodayScreen(
                    state = TodayUiState.Content(content, isStale = false),
                    actions = TodayActions(
                        onDone = { events += "done $it" },
                        onSkip = { events += "skip $it" },
                        onOpenTrain = { events += "train" },
                        onOpenFuel = { events += "fuel" },
                        onOpenCoach = { events += "coach" },
                        onRefuelEaten = { events += "eaten" },
                        onOpenShop = { events += "shop" },
                        onOpenSettings = { events += "settings" }
                    )
                )
            }
        }
        composeRule.waitForIdle()
    }

    @Test
    fun theHeroReadsAsOneSummaryBeforeTheTopBar() {
        show()
        composeRule.onNodeWithTag(TODAY_HERO_TAG)
            .assertContentDescriptionEquals(
                "Readiness 78 out of 100. Hard day. Eat for it. Sleep 7 hours 42 minutes. " +
                    "HRV 6 milliseconds above your recent average. Monday 21/12/2026."
            )
        composeRule.onNodeWithTag(TODAY_HERO_TAG).assert(isHeading())
        val bar = composeRule.onNodeWithTag("app-top-bar").fetchSemanticsNode()
        assertEquals(1f, bar.config.getOrNull(SemanticsProperties.TraversalIndex))
        val hero = composeRule.onNodeWithTag(TODAY_HERO_TAG).fetchSemanticsNode()
        assertEquals(null, hero.config.getOrNull(SemanticsProperties.TraversalIndex))
    }

    @Test
    fun theRefuelCardReadsAsOneSentenceAndItsActionsWork() {
        show(TodaySamples.refuel)
        composeRule.onNodeWithContentDescription(
            "Eat by 9:52 am: 75 grams of carbs, 20 grams of protein and 600 ml of fluid."
        ).assertExists()
        composeRule.onNodeWithText("I've eaten").performScrollTo().performClick()
        composeRule.onNodeWithText("See meals").performScrollTo().performClick()
        assertEquals(listOf("eaten", "fuel"), events)
    }

    @Test
    fun theRefuelCardOffersTheCoachWhenNoMealCoversIt() {
        show(TodaySamples.refuelShort)
        composeRule.onNodeWithText("Ask the coach").performScrollTo().performClick()
        assertEquals(listOf("coach"), events)
    }

    @Test
    fun missingReadinessIsSaidInWords() {
        assertEquals(
            "Readiness: Not enough data yet. Still needed: sleep, HRV, resting heart rate. " +
                "No plan yet. Set a goal. Monday 21/12/2026.",
            heroSummary(TodaySamples.nothingYet)
        )
    }

    @Test
    fun todayTileReadsTheDurationAsMinutes() {
        show()
        composeRule.onNodeWithContentDescription("50 minutes").assertExists()
    }

    @Test
    fun everyActionIsAtLeast48Dp() {
        show()
        val minimum = with(composeRule.density) { 48 * density }
        val clickable = composeRule.onAllNodes(SemanticsMatcher.keyIsDefined(SemanticsActions.OnClick))
            .fetchSemanticsNodes()
        assertTrue(clickable.size >= 6)
        clickable.forEach { node: SemanticsNode ->
            assertTrue("$node is narrower than 48 dp", node.touchBoundsInRoot.width >= minimum - 1f)
            assertTrue("$node is shorter than 48 dp", node.touchBoundsInRoot.height >= minimum - 1f)
        }
    }

    @Test
    fun tilesAndAvatarDoWhatTheySay() {
        show()
        val id = SampleData.plannedToday.id
        composeRule.onNodeWithContentDescription("Mark Threshold intervals done").performScrollTo().performClick()
        composeRule.onNodeWithContentDescription("Skip Threshold intervals").performScrollTo().performClick()
        composeRule.onNodeWithContentDescription("Open Fuel").performScrollTo().performClick()
        composeRule.onNodeWithContentDescription("Open Shop").performScrollTo().performClick()
        composeRule.onNodeWithText("Review").performScrollTo().performClick()
        composeRule.onNodeWithContentDescription("Settings").performClick()
        assertEquals(listOf("done $id", "skip $id", "fuel", "shop", "train", "settings"), events)
    }

    @Test
    fun aSavingWorkoutCannotBeSentTwice() {
        show(TodaySamples.hardDay.copy(workout = TodaySamples.hardDay.workout.copy(isSubmitting = true)))
        composeRule.onNodeWithContentDescription("Mark Threshold intervals done").performScrollTo().assertIsNotEnabled()
    }

    @Test
    fun screensWithoutAHeroKeepTheTitle() {
        composeRule.setContent {
            FuelstrideTheme(reduceMotion = true, reduceTransparency = true) {
                TodayScreen(state = TodayUiState.Empty, actions = TodayActions())
            }
        }
        composeRule.onNodeWithText("Today").assert(isHeading())
    }

    @Test
    fun theTopBarGainsItsTitleOnceContentScrollsUnderIt() {
        show()
        assertEquals(0, composeRule.onAllNodesWithText("Today").fetchSemanticsNodes().size)
        composeRule.onNodeWithTag(TODAY_SCROLL_TAG).performTouchInput { swipeUp() }
        composeRule.waitForIdle()
        composeRule.onNodeWithText("Today").assert(isHeading())
    }
}
