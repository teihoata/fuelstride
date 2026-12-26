package nz.fuelstride.app.feature.train

import androidx.compose.foundation.layout.Box
import androidx.compose.foundation.layout.padding
import androidx.compose.runtime.Composable
import androidx.compose.runtime.CompositionLocalProvider
import androidx.compose.ui.Modifier
import androidx.compose.ui.platform.LocalDensity
import androidx.compose.ui.test.isDialog
import androidx.compose.ui.test.junit4.v2.createComposeRule
import androidx.compose.ui.test.onRoot
import androidx.compose.ui.unit.Density
import androidx.compose.ui.unit.dp
import androidx.test.ext.junit.runners.AndroidJUnit4
import com.github.takahirom.roborazzi.captureRoboImage
import java.time.LocalDate
import java.time.ZoneId
import nz.fuelstride.core.model.JobStatus
import nz.fuelstride.core.model.PlannedWorkoutStatus
import nz.fuelstride.core.model.TrainingPlan
import nz.fuelstride.core.repository.LoadErrorKind
import nz.fuelstride.design.Appearance
import nz.fuelstride.design.FuelstrideTheme
import nz.fuelstride.design.Surface
import nz.fuelstride.design.ThemeSettings
import org.junit.Rule
import org.junit.Test
import org.junit.runner.RunWith
import org.robolectric.RuntimeEnvironment
import org.robolectric.annotation.Config
import org.robolectric.annotation.GraphicsMode

@RunWith(AndroidJUnit4::class)
@GraphicsMode(GraphicsMode.Mode.NATIVE)
@Config(qualifiers = "w411dp-h891dp-xxhdpi")
class TrainScreenshotTest {
    @get:Rule
    val composeRule = createComposeRule()

    private val zone: ZoneId = ZoneId.of("Pacific/Auckland")
    private val today: LocalDate = LocalDate.of(2026, 12, 21)

    private fun sampleContent(notice: String? = null): TrainContent {
        val weekDates = (0 until 7).map { today.plusDays(it.toLong()) }
        val weekDays = weekDates.mapIndexed { index, date ->
            WeekDayUi(
                date = date,
                dayLabel = date.dayOfWeek.getDisplayName(
                    java.time.format.TextStyle.SHORT,
                    java.util.Locale.forLanguageTag("en-NZ")
                ),
                dateLabel = date.dayOfMonth.toString().padStart(2, '0'),
                hasWorkout = index < 2,
                isComplete = false,
                isSelected = index == 0
            )
        }
        val volume = listOf(120, 180, 150, 210, 160, 240, 200, 260).mapIndexed { index, minutes ->
            WeeklyVolumePoint(today.minusWeeks((7 - index).toLong()), minutes)
        }
        return TrainContent(
            today = today,
            weekStart = today,
            selectedDate = today,
            weekDays = weekDays,
            selectedDayWorkouts = listOf(SampleData.plannedToday),
            weekWorkouts = listOf(SampleData.plannedToday, SampleData.plannedIntervals),
            plan = SampleData.plan,
            planWeek = SampleData.plan.weeks.first(),
            goal = SampleData.goal,
            workouts = listOf(SampleData.workout),
            insights = SampleData.insights,
            weeklyVolume = volume,
            pendingProposal = SampleData.proposal,
            notice = notice
        )
    }

    private fun capture(name: String, dark: Boolean = false, fontScale: Float = 1f, content: @Composable () -> Unit) {
        composeRule.setContent {
            FuelstrideTheme(
                settings = ThemeSettings(
                    appearance = if (dark) Appearance.Dark else Appearance.Light,
                    dynamicColor = false
                ),
                reduceMotion = true,
                reduceTransparency = true
            ) {
                val density = LocalDensity.current
                CompositionLocalProvider(
                    LocalDensity provides Density(density = density.density, fontScale = fontScale)
                ) {
                    content()
                }
            }
        }
        composeRule.waitForIdle()
        composeRule.onRoot().captureRoboImage("src/test/screenshots/train-$name.png")
    }

    @Test
    fun loading() = capture("loading-light") {
        TrainScreen(state = TrainUiState.Loading, actions = TrainActions())
    }

    @Test
    fun empty() = capture("empty-light") {
        TrainScreen(state = TrainUiState.Empty, actions = TrainActions())
    }

    @Test
    fun errorOffline() = capture("error-offline-light") {
        TrainScreen(
            state = TrainUiState.Error(LoadErrorKind.OFFLINE, message = null),
            actions = TrainActions()
        )
    }

    @Test
    fun errorApi() = capture("error-api-light") {
        TrainScreen(
            state = TrainUiState.Error(LoadErrorKind.API, "Server error"),
            actions = TrainActions()
        )
    }

    @Test
    @Config(qualifiers = "w411dp-h1500dp-xxhdpi")
    fun contentLight() = capture("content-light") {
        TrainScreen(
            state = TrainUiState.Content(sampleContent(), isStale = false),
            actions = TrainActions()
        )
    }

    @Test
    @Config(qualifiers = "w411dp-h1500dp-xxhdpi")
    fun contentDark() = capture("content-dark", dark = true) {
        TrainScreen(
            state = TrainUiState.Content(sampleContent(), isStale = false),
            actions = TrainActions()
        )
    }

    @Test
    @Config(qualifiers = "w411dp-h1600dp-xxhdpi")
    fun contentOffline() = capture("content-offline-light") {
        TrainScreen(
            state = TrainUiState.Content(sampleContent(), isStale = true, refreshFailed = true),
            actions = TrainActions()
        )
    }

    @Test
    @Config(qualifiers = "w411dp-h1600dp-xxhdpi")
    fun contentAcceptedNotice() = capture("content-accepted-light") {
        TrainScreen(
            state = TrainUiState.Content(
                sampleContent(notice = "Plan accepted. Your new plan is active."),
                isStale = false
            ),
            actions = TrainActions()
        )
    }

    @Test
    @Config(qualifiers = "w411dp-h1500dp-xxhdpi")
    fun contentFont200() = capture("content-font200", fontScale = 2f) {
        TrainScreen(
            state = TrainUiState.Content(sampleContent(), isStale = false),
            actions = TrainActions()
        )
    }

    @Test
    fun stopPlanConfirmation() {
        composeRule.setContent {
            FuelstrideTheme(
                settings = ThemeSettings(appearance = Appearance.Light, dynamicColor = false),
                reduceMotion = true,
                reduceTransparency = true
            ) {
                StopPlanSheet(visible = true, onDismiss = {}, onConfirm = {})
            }
        }
        composeRule.waitForIdle()
        composeRule.onNode(isDialog()).captureRoboImage("src/test/screenshots/train-stop-confirm-light.png")
    }

    private fun captureMoveSheet(name: String, dark: Boolean = false, fontScale: Float = 1f, move: MoveUi) {
        // A sheet is its own window, so the font scale has to be the device's.
        RuntimeEnvironment.setFontScale(fontScale)
        composeRule.setContent {
            FuelstrideTheme(
                settings = ThemeSettings(
                    appearance = if (dark) Appearance.Dark else Appearance.Light,
                    dynamicColor = false
                ),
                reduceMotion = true,
                reduceTransparency = true
            ) {
                MoveSheet(move = move, onDismiss = {}, onPick = {}, onRetry = {})
            }
        }
        composeRule.waitForIdle()
        composeRule.onNode(isDialog()).captureRoboImage("src/test/screenshots/train-$name.png")
    }

    private val choices = MoveUi.Choose(
        workout = SampleData.plannedToday,
        dates = listOf(today.plusDays(2), today.plusDays(3), today.plusDays(6))
    )

    @Test
    fun moveSheetLight() = captureMoveSheet("move-light", move = choices)

    @Test
    fun moveSheetDark() = captureMoveSheet("move-dark", dark = true, move = choices)

    @Test
    fun moveSheetFont200() = captureMoveSheet("move-font200", fontScale = 2f, move = choices)

    @Test
    fun moveSheetOffline() = captureMoveSheet(
        "move-offline-light",
        move = choices.copy(
            error = "Couldn't move it: no connection to Fuelstride. It's still on Monday 21/12/2026."
        )
    )

    private fun moved() = sampleContent().copy(
        moved = MovedUi(SampleData.plannedToday.id, today.plusDays(2), today)
    )

    @Test
    @Config(qualifiers = "w411dp-h1500dp-xxhdpi")
    fun movedLight() = capture("moved-light") {
        TrainScreen(state = TrainUiState.Content(moved(), isStale = false), actions = TrainActions())
    }

    @Test
    @Config(qualifiers = "w411dp-h1500dp-xxhdpi")
    fun movedDark() = capture("moved-dark", dark = true) {
        TrainScreen(state = TrainUiState.Content(moved(), isStale = false), actions = TrainActions())
    }

    @Test
    @Config(qualifiers = "w411dp-h1500dp-xxhdpi")
    fun movedFont200() = capture("moved-font200", fontScale = 2f) {
        TrainScreen(state = TrainUiState.Content(moved(), isStale = false), actions = TrainActions())
    }

    @Test
    fun plannedWorkoutDetailLight() = capture("planned-detail-light") {
        PlannedWorkoutDetailScreen(workout = SampleData.plannedIntervals, onBack = {})
    }

    @Test
    fun plannedWorkoutDetailDark() = capture("planned-detail-dark", dark = true) {
        PlannedWorkoutDetailScreen(workout = SampleData.plannedToday, onBack = {})
    }

    @Test
    fun workoutDetailLight() = capture("workout-detail-light") {
        WorkoutDetailScreen(workout = SampleData.workout, zone = zone, onBack = {})
    }

    @Test
    fun workoutDetailDark() = capture("workout-detail-dark", dark = true) {
        WorkoutDetailScreen(workout = SampleData.workout, zone = zone, onBack = {})
    }

    @Test
    fun planFlowNoGoal() = capture("plan-flow-no-goal-light") {
        PlanFlowScreen(flow = PlanFlowUi.NoGoal, zone = zone, actions = PlanFlowActions())
    }

    @Test
    fun planFlowGoalSummary() = capture("plan-flow-goal-light") {
        PlanFlowScreen(
            flow = PlanFlowUi.GoalSummary(SampleData.goal, hasActivePlan = true),
            zone = zone,
            actions = PlanFlowActions()
        )
    }

    @Test
    fun planFlowProgress() = capture("plan-flow-progress-light") {
        PlanFlowScreen(
            flow = PlanFlowUi.Progress(
                jobId = "job1",
                status = JobStatus.RUNNING,
                message = "Building your plan from your goal and recent training…"
            ),
            zone = zone,
            actions = PlanFlowActions()
        )
    }

    @Test
    @Config(qualifiers = "w411dp-h1500dp-xxhdpi")
    fun planFlowReviewLight() = capture("plan-flow-review-light") {
        PlanFlowScreen(
            flow = PlanFlowUi.Review(SampleData.proposal, changedPlan()),
            zone = zone,
            actions = PlanFlowActions(),
            currentPlan = SampleData.plan
        )
    }

    @Test
    @Config(qualifiers = "w411dp-h1500dp-xxhdpi")
    fun planFlowReviewDark() = capture("plan-flow-review-dark", dark = true) {
        PlanFlowScreen(
            flow = PlanFlowUi.Review(SampleData.proposal, changedPlan()),
            zone = zone,
            actions = PlanFlowActions(),
            currentPlan = SampleData.plan
        )
    }

    @Test
    @Config(qualifiers = "w411dp-h1500dp-xxhdpi")
    fun planFlowReviewSubmitting() = capture("plan-flow-review-saving-light") {
        PlanFlowScreen(
            flow = PlanFlowUi.Review(
                proposal = SampleData.proposal,
                plan = SampleData.plan,
                isSubmitting = true,
                errorMessage = "Turn on AI processing in Settings to generate a plan."
            ),
            zone = zone,
            actions = PlanFlowActions()
        )
    }

    @Test
    fun planFlowFailed() = capture("plan-flow-failed-light") {
        PlanFlowScreen(
            flow = PlanFlowUi.Failed("Something went wrong. Try again.", SampleData.goal),
            zone = zone,
            actions = PlanFlowActions()
        )
    }

    @Test
    fun planFlowFailedOffline() = capture("plan-flow-failed-offline-light") {
        PlanFlowScreen(
            flow = PlanFlowUi.Failed(OFFLINE_MESSAGE, SampleData.goal, offline = true),
            zone = zone,
            actions = PlanFlowActions()
        )
    }

    @Test
    fun loadingDark() = capture("loading-dark", dark = true) {
        TrainScreen(state = TrainUiState.Loading, actions = TrainActions())
    }

    @Test
    fun emptyDark() = capture("empty-dark", dark = true) {
        TrainScreen(state = TrainUiState.Empty, actions = TrainActions())
    }

    @Test
    fun errorDark() = capture("error-offline-dark", dark = true) {
        TrainScreen(state = TrainUiState.Error(LoadErrorKind.OFFLINE, message = null), actions = TrainActions())
    }

    @Test
    fun offlineDark() = capture("content-offline-dark", dark = true) {
        TrainScreen(
            state = TrainUiState.Content(sampleContent(), isStale = true, refreshFailed = true),
            actions = TrainActions()
        )
    }

    @Test
    fun doneDark() = capture("content-done-dark", dark = true) {
        val done = SampleData.plannedToday.copy(status = PlannedWorkoutStatus.DONE)
        TrainScreen(
            state = TrainUiState.Content(sampleContent().copy(selectedDayWorkouts = listOf(done)), isStale = false),
            actions = TrainActions()
        )
    }

    @Test
    fun restLight() = capture("content-rest-light") {
        val rest = sampleContent().copy(selectedDayWorkouts = emptyList())
        TrainScreen(state = TrainUiState.Content(rest, isStale = false), actions = TrainActions())
    }

    @Test
    @Config(qualifiers = "w411dp-h1500dp-xxhdpi")
    fun detailFont200() = capture("workout-detail-font200", fontScale = 2f) {
        WorkoutDetailScreen(workout = SampleData.workout, zone = zone, onBack = {})
    }

    @Test
    fun proposalSheetLight() = capture("proposal-sheet-light") {
        Surface {
            Box(modifier = Modifier.padding(16.dp)) {
                ProposalSheetContent(
                    flow = PlanFlowUi.Review(SampleData.proposal, changedPlan()),
                    currentPlan = SampleData.plan,
                    zone = zone,
                    actions = PlanFlowActions()
                )
            }
        }
    }

    @Test
    fun proposalSheetDark() = capture("proposal-sheet-dark", dark = true) {
        Surface {
            Box(modifier = Modifier.padding(16.dp)) {
                ProposalSheetContent(
                    flow = PlanFlowUi.Review(SampleData.proposal, changedPlan()),
                    currentPlan = SampleData.plan,
                    zone = zone,
                    actions = PlanFlowActions()
                )
            }
        }
    }

    @Test
    @Config(qualifiers = "w411dp-h1500dp-xxhdpi")
    fun proposalSheetFont200() = capture("proposal-sheet-font200", fontScale = 2f) {
        Surface {
            Box(modifier = Modifier.padding(16.dp)) {
                ProposalSheetContent(
                    flow = PlanFlowUi.Review(SampleData.proposal, changedPlan()),
                    currentPlan = SampleData.plan,
                    zone = zone,
                    actions = PlanFlowActions()
                )
            }
        }
    }

    private fun changedPlan(): TrainingPlan {
        val first = SampleData.plan.weeks.first()
        val moved = SampleData.plannedIntervals.copy(date = "2026-12-23", title = "Tempo run")
        return SampleData.plan.copy(
            weeks = listOf(first.copy(days = listOf(SampleData.plannedToday, moved))) + SampleData.plan.weeks.drop(1)
        )
    }
}
