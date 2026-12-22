package nz.fuelstride.app.feature.train

import androidx.compose.ui.semantics.SemanticsProperties
import androidx.compose.ui.semantics.getOrNull
import androidx.compose.ui.test.SemanticsMatcher
import androidx.compose.ui.test.assert
import androidx.compose.ui.test.assertHeightIsAtLeast
import androidx.compose.ui.test.assertWidthIsAtLeast
import androidx.compose.ui.test.hasClickAction
import androidx.compose.ui.test.junit4.v2.createComposeRule
import androidx.compose.ui.test.onNodeWithContentDescription
import androidx.compose.ui.test.onNodeWithTag
import androidx.compose.ui.test.onNodeWithText
import androidx.compose.ui.test.performClick
import androidx.compose.ui.unit.dp
import androidx.test.ext.junit.runners.AndroidJUnit4
import java.time.LocalDate
import nz.fuelstride.design.FuelstrideTheme
import org.junit.Assert.assertEquals
import org.junit.Rule
import org.junit.Test
import org.junit.runner.RunWith
import org.robolectric.annotation.Config

@RunWith(AndroidJUnit4::class)
@Config(qualifiers = "w360dp-h1600dp-xhdpi")
class TrainSemanticsTest {
    @get:Rule
    val composeRule = createComposeRule()

    private val monday: LocalDate = LocalDate.of(2026, 12, 21)

    private val content = TrainContent(
        today = monday,
        weekStart = monday,
        selectedDate = monday,
        weekDays = (0L until 7L).map { offset ->
            val date = monday.plusDays(offset)
            WeekDayUi(date, "", "", hasWorkout = offset < 2, isComplete = false, isSelected = offset == 0L)
        },
        selectedDayWorkouts = listOf(SampleData.plannedToday),
        weekWorkouts = listOf(SampleData.plannedToday, SampleData.plannedIntervals),
        plan = SampleData.plan,
        planWeek = SampleData.plan.weeks.first(),
        goals = listOf(SampleData.goal),
        workouts = listOf(SampleData.workout),
        insights = SampleData.insights,
        weeklyVolume = emptyList(),
        pendingProposal = SampleData.proposal,
        notice = null
    )

    private fun show(actions: TrainActions = TrainActions()) {
        composeRule.setContent {
            FuelstrideTheme(reduceMotion = true, reduceTransparency = true) {
                TrainScreen(state = TrainUiState.Content(content, isStale = false), actions = actions)
            }
        }
    }

    @Test
    fun theHeroSaysTheWeekAndSummarisesTheSkyline() {
        show()

        composeRule.onNodeWithText("Week 1. Base building.").assertExists()
        composeRule.onNodeWithTag(SKYLINE_TAG).assert(
            SemanticsMatcher("has a spoken week summary") { node ->
                node.config.getOrNull(SemanticsProperties.ContentDescription).orEmpty().any {
                    it.startsWith("The week's training. Monday, today, Easy run, 40 minutes, planned.") &&
                        it.endsWith("Sunday, rest day.")
                }
            }
        )
    }

    @Test
    fun talkBackReachesTheSkylineFirst() {
        show()

        composeRule.onNodeWithTag(SKYLINE_TAG)
            .assert(SemanticsMatcher.expectValue(SemanticsProperties.TraversalIndex, -1f))
            .assert(SemanticsMatcher.expectValue(SemanticsProperties.IsTraversalGroup, true))
    }

    @Test
    fun daysAndActionsAreBigEnoughToTouch() {
        var done: String? = null
        show(TrainActions(onDone = { done = it }))

        composeRule.onNodeWithContentDescription("Sunday, rest day")
            .assert(hasClickAction())
            .assertWidthIsAtLeast(48.dp)
            .assertHeightIsAtLeast(48.dp)
        listOf("Previous week", "Next week", "Done", "Skip", "Review").forEach { label ->
            composeRule.onNodeWithContentDescription(label).assertHeightIsAtLeast(48.dp)
        }
        composeRule.onNodeWithContentDescription("Done").performClick()
        assertEquals(SampleData.plannedToday.id, done)
    }

    @Test
    fun sessionDurationIsSpokenAsMinutes() {
        show()
        composeRule.onNodeWithContentDescription("40 minutes").assertExists()
    }

    @Test
    fun aSessionOpensFromTheShapeThatWasTapped() {
        val opened = mutableListOf<String>()
        show(TrainActions(onOpenPlanned = { _, from -> opened += from }))

        composeRule.onNodeWithText("Build aerobic base").performClick()
        composeRule.onNodeWithText("Mon 21/12/2026", substring = true).performClick()

        assertEquals(listOf(cardKey(SampleData.plannedToday.id), rowKey(SampleData.plannedToday.id)), opened)
    }
}
