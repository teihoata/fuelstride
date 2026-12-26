@file:Suppress("TooManyFunctions")

package nz.fuelstride.app.feature.train

import androidx.compose.animation.AnimatedContent
import androidx.compose.animation.ExperimentalSharedTransitionApi
import androidx.compose.animation.SharedTransitionLayout
import androidx.compose.animation.core.tween
import androidx.compose.animation.fadeIn
import androidx.compose.animation.fadeOut
import androidx.compose.animation.togetherWith
import androidx.compose.foundation.layout.Arrangement
import androidx.compose.foundation.layout.Box
import androidx.compose.foundation.layout.Column
import androidx.compose.foundation.layout.PaddingValues
import androidx.compose.foundation.layout.fillMaxSize
import androidx.compose.foundation.layout.fillMaxWidth
import androidx.compose.foundation.layout.height
import androidx.compose.foundation.layout.padding
import androidx.compose.foundation.lazy.LazyColumn
import androidx.compose.foundation.lazy.LazyListState
import androidx.compose.foundation.lazy.rememberLazyListState
import androidx.compose.runtime.Composable
import androidx.compose.runtime.CompositionLocalProvider
import androidx.compose.runtime.LaunchedEffect
import androidx.compose.runtime.getValue
import androidx.compose.runtime.mutableIntStateOf
import androidx.compose.runtime.mutableStateOf
import androidx.compose.runtime.remember
import androidx.compose.runtime.saveable.rememberSaveable
import androidx.compose.runtime.setValue
import androidx.compose.ui.Alignment
import androidx.compose.ui.Modifier
import androidx.compose.ui.graphics.vector.ImageVector
import androidx.compose.ui.platform.LocalContext
import androidx.compose.ui.unit.dp
import androidx.lifecycle.ViewModel
import androidx.lifecycle.ViewModelProvider
import androidx.lifecycle.compose.collectAsStateWithLifecycle
import androidx.lifecycle.viewmodel.compose.viewModel
import androidx.navigation.NavGraphBuilder
import androidx.navigation.NavHostController
import androidx.navigation.compose.composable
import java.time.LocalDate
import java.time.ZoneId
import nz.fuelstride.app.FuelstrideApplication
import nz.fuelstride.app.feature.goal.GoalRow
import nz.fuelstride.app.feature.goal.GoalSignals
import nz.fuelstride.app.feature.goal.OnGoalSaved
import nz.fuelstride.app.feature.goal.goalSummaryText
import nz.fuelstride.app.feature.review.WeeklyReviewRow
import nz.fuelstride.app.feature.settings.SettingsConfirmSheet
import nz.fuelstride.app.feature.settings.SettingsRoutes
import nz.fuelstride.app.navigation.HeroUnderTopBar
import nz.fuelstride.app.navigation.Routes
import nz.fuelstride.app.navigation.TopLevelDestination
import nz.fuelstride.core.model.PlannedWorkoutStatus
import nz.fuelstride.core.repository.LoadErrorKind
import nz.fuelstride.design.EmptyState
import nz.fuelstride.design.Energy
import nz.fuelstride.design.ErrorState
import nz.fuelstride.design.FuelstrideSymbols
import nz.fuelstride.design.LocalReduceMotion
import nz.fuelstride.design.Screen
import nz.fuelstride.design.Sheet
import nz.fuelstride.design.Skeleton
import nz.fuelstride.design.StateShape
import nz.fuelstride.design.Toast
import nz.fuelstride.design.chromeInsets

fun NavGraphBuilder.trainGraph(navController: NavHostController) {
    composable(TopLevelDestination.Train.route) {
        TrainRoute(
            onOpenGoal = { navController.navigate(Routes.GOAL) { launchSingleTop = true } },
            onOpenReview = { navController.navigate(Routes.WEEKLY_REVIEW) { launchSingleTop = true } },
            onConnectAi = {
                navController.navigate(SettingsRoutes.AI) { launchSingleTop = true }
            }
        )
    }
}

@Suppress("LongMethod")
@Composable
private fun TrainRoute(onConnectAi: () -> Unit, onOpenGoal: () -> Unit, onOpenReview: () -> Unit) {
    val container = (LocalContext.current.applicationContext as FuelstrideApplication).container
    val factory = remember(container) {
        object : ViewModelProvider.Factory {
            @Suppress("UNCHECKED_CAST")
            override fun <T : ViewModel> create(modelClass: Class<T>): T {
                val clock = container.clock
                return TrainViewModel(
                    data = container.trainDataSource,
                    zone = clock.zone,
                    today = { LocalDate.now(clock) }
                ) as T
            }
        }
    }
    val viewModel: TrainViewModel = viewModel(factory = factory)
    OnGoalSaved(viewModel::refresh)
    val planRequested by GoalSignals.planRequested.collectAsStateWithLifecycle()
    LaunchedEffect(planRequested) {
        if (planRequested) {
            GoalSignals.planRequested.value = false
            viewModel.generateForNewGoal()
        }
    }
    TrainHost(
        viewModel = viewModel,
        zone = container.clock.zone,
        onConnectAi = onConnectAi,
        onOpenGoal = onOpenGoal,
        onOpenReview = onOpenReview
    )
}

/** The detail on screen: a planned session or a completed workout, and the shape it opened from. */
private data class Opened(val planned: String? = null, val workout: String? = null)

@OptIn(ExperimentalSharedTransitionApi::class)
@Suppress("LongMethod", "CyclomaticComplexMethod")
@Composable
private fun TrainHost(
    viewModel: TrainViewModel,
    zone: ZoneId,
    onConnectAi: () -> Unit,
    onOpenGoal: () -> Unit,
    onOpenReview: () -> Unit
) {
    val state by viewModel.uiState.collectAsStateWithLifecycle()
    val flow by viewModel.planFlow.collectAsStateWithLifecycle()
    var selectedPlannedId by rememberSaveable { mutableStateOf<String?>(null) }
    var selectedWorkoutId by rememberSaveable { mutableStateOf<String?>(null) }
    var openKey by rememberSaveable { mutableStateOf<String?>(null) }
    // A proposal opened from its ticket is reviewed in a sheet; a generated one stays in the flow.
    var reviewInSheet by rememberSaveable { mutableStateOf(false) }
    var confirmingStop by rememberSaveable { mutableStateOf(false) }
    var pulse by remember { mutableIntStateOf(0) }
    val listState = rememberLazyListState()
    val content = (state as? TrainUiState.Content)?.data
    val review = flow as? PlanFlowUi.Review
    val flowActions = PlanFlowActions(
        onBack = viewModel::backFromFlow,
        onConfirm = viewModel::confirmGenerate,
        onRetry = viewModel::retryGenerate,
        onAccept = viewModel::acceptProposal,
        onReject = viewModel::rejectProposal,
        onConnectAi = onConnectAi
    )
    LaunchedEffect(flow == PlanFlowUi.Idle) {
        if (flow == PlanFlowUi.Idle) reviewInSheet = false
    }
    if (flow != PlanFlowUi.Idle && !(reviewInSheet && review != null)) {
        PlanFlowScreen(flow = flow, zone = zone, actions = flowActions, currentPlan = content?.plan)
        return
    }
    val actions = TrainActions(
        onRetry = viewModel::refresh,
        onSelectDay = viewModel::selectDay,
        onPreviousWeek = viewModel::previousWeek,
        onNextWeek = viewModel::nextWeek,
        onOpenPlanned = { id, from ->
            openKey = from
            selectedPlannedId = id
        },
        onOpenWorkout = { id ->
            openKey = historyKey(id)
            selectedWorkoutId = id
        },
        onOpenProposal = { id ->
            reviewInSheet = true
            viewModel.openProposal(id)
        },
        onStartGenerate = viewModel::startGenerate,
        onStopPlan = { confirmingStop = true },
        onOpenGoal = onOpenGoal,
        onOpenReview = onOpenReview,
        onDismissNotice = viewModel::dismissNotice,
        onDone = { id ->
            pulse += 1
            viewModel.markDone(id)
        },
        onSkip = viewModel::skipWorkout,
        onMove = viewModel::openMove,
        onUndoMove = viewModel::undoMove
    )
    val reduceMotion = LocalReduceMotion.current
    SharedTransitionLayout {
        AnimatedContent(
            targetState = Opened(selectedPlannedId, selectedWorkoutId),
            transitionSpec = {
                val spec = tween<Float>(if (reduceMotion) REDUCED_MILLIS else FADE_MILLIS)
                fadeIn(spec) togetherWith fadeOut(spec)
            },
            label = "trainOpen"
        ) { opened ->
            val scopes = if (reduceMotion) null else OpenScopes(this@SharedTransitionLayout, this)
            CompositionLocalProvider(LocalOpenScopes provides scopes) {
                val planned = opened.planned?.let { id ->
                    content?.plan?.weeks?.flatMap { it.days }?.firstOrNull { it.id == id }
                }
                val workout = opened.workout?.let { id -> content?.workouts?.firstOrNull { it.id == id } }
                when {
                    planned != null -> {
                        PlannedWorkoutDetailScreen(planned, { selectedPlannedId = null }, openKey = openKey)
                    }

                    workout != null -> {
                        WorkoutDetailScreen(workout, zone, { selectedWorkoutId = null }, openKey = openKey)
                    }

                    else -> TrainScreen(
                        state = state,
                        actions = actions,
                        zone = zone,
                        listState = listState,
                        pulse = pulse
                    )
                }
            }
        }
    }
    val move by viewModel.moveFlow.collectAsStateWithLifecycle()
    MoveSheet(
        move = move,
        onDismiss = viewModel::closeMove,
        onPick = viewModel::moveTo,
        onRetry = viewModel::openMove
    )
    StopPlanSheet(
        visible = confirmingStop,
        onDismiss = { confirmingStop = false },
        onConfirm = {
            confirmingStop = false
            viewModel.stopPlan()
        }
    )
    Sheet(
        visible = reviewInSheet && review != null,
        onDismissRequest = viewModel::backFromFlow,
        title = "Review proposal"
    ) {
        if (review != null) ProposalSheetContent(review, content?.plan, zone, flowActions)
    }
}

@Composable
internal fun StopPlanSheet(visible: Boolean, onDismiss: () -> Unit, onConfirm: () -> Unit) {
    SettingsConfirmSheet(
        visible = visible,
        title = "Stop this plan?",
        message = "Upcoming sessions go. Your recorded training stays, and you can build a new plan.",
        confirmLabel = "Stop plan",
        dismissLabel = "Keep plan",
        busy = false,
        onDismiss = onDismiss,
        onConfirm = onConfirm
    )
}

@Composable
internal fun TrainScreen(
    state: TrainUiState,
    actions: TrainActions,
    modifier: Modifier = Modifier,
    zone: ZoneId = ZoneId.of("Pacific/Auckland"),
    listState: LazyListState = rememberLazyListState(),
    pulse: Int = 0
) {
    Screen(modifier = modifier) {
        when (state) {
            TrainUiState.Loading -> TrainLoading()
            TrainUiState.Empty -> TrainEmpty(actions)
            is TrainUiState.Error -> TrainError(state = state, onRetry = actions.onRetry)
            is TrainUiState.Content -> TrainContentScreen(state, actions, zone, listState, pulse)
        }
    }
}

/** Skeletons in the shape of the real content: the hero, the day's card and a trend. */
@Composable
private fun TrainLoading() {
    val chrome = chromeInsets()
    Column(modifier = Modifier.fillMaxSize(), verticalArrangement = Arrangement.spacedBy(12.dp)) {
        Skeleton(
            modifier = Modifier
                .fillMaxWidth()
                .height(chrome.top + 300.dp),
            contentDescription = "Loading training"
        )
        listOf("Loading plan" to 240, "Loading trends" to 190).forEach { (description, height) ->
            Skeleton(
                modifier = Modifier
                    .fillMaxWidth()
                    .padding(horizontal = 20.dp)
                    .height(height.dp),
                contentDescription = description
            )
        }
    }
}

@Composable
private fun TrainEmpty(actions: TrainActions) {
    val chrome = chromeInsets()
    Column(modifier = Modifier.padding(top = chrome.top, bottom = chrome.bottom)) {
        EmptyState(
            title = "No training yet.",
            message = "Generate a plan from your goal or connect a source to see your training.",
            actionLabel = "Generate a plan",
            onAction = actions.onStartGenerate,
            energy = Energy.Stride,
            shape = StateShape.Chevron,
            modifier = Modifier.weight(1f)
        )
        Gutter { GoalRow(summary = "See or change your goal", onClick = actions.onOpenGoal) }
    }
}

@Composable
private fun TrainError(state: TrainUiState.Error, onRetry: () -> Unit) {
    val chrome = chromeInsets()
    val offline = state.kind == LoadErrorKind.OFFLINE
    ErrorState(
        title = if (offline) "You're offline." else "Could not load your training.",
        message = if (offline) {
            "Check your connection and try again."
        } else {
            state.message?.takeIf { it.isNotBlank() } ?: "Something went wrong. Try again."
        },
        onRetry = onRetry,
        energy = Energy.Stride,
        shape = StateShape.Chevron,
        modifier = Modifier
            .fillMaxSize()
            .padding(top = chrome.top, bottom = chrome.bottom)
    )
}

@Suppress("LongMethod")
@Composable
private fun TrainContentScreen(
    state: TrainUiState.Content,
    actions: TrainActions,
    zone: ZoneId,
    listState: LazyListState,
    pulse: Int
) {
    val content = state.data
    val chrome = chromeInsets()
    HeroUnderTopBar(scrolled = listState.canScrollBackward)
    Box(modifier = Modifier.fillMaxSize()) {
        LazyColumn(
            state = listState,
            modifier = Modifier.fillMaxSize(),
            contentPadding = PaddingValues(bottom = chrome.bottom + 32.dp),
            verticalArrangement = Arrangement.spacedBy(12.dp)
        ) {
            item(key = "hero") { TrainHero(content, actions, zone, pulse) }
            item(key = "day") { Gutter { SelectedDay(content, actions) } }
            content.pendingProposal?.let { proposal ->
                item(key = "proposal") {
                    Gutter { ProposalTicket(proposal) { actions.onOpenProposal(proposal.id) } }
                }
            }
            item(key = "calendar") {
                Column(verticalArrangement = Arrangement.spacedBy(12.dp)) {
                    Gutter { GoalRow(summary = goalSummaryText(content.goal), onClick = actions.onOpenGoal) }
                    Gutter { PlanCalendar(content.weekWorkouts, content.plan != null, actions) }
                }
            }
            item(key = "review") { Gutter { WeeklyReviewRow(onClick = actions.onOpenReview) } }
            item(key = "trends") { Gutter { TrendsSection(content) } }
            item(key = "history") { Gutter { HistorySection(content.workouts, zone, actions) } }
        }
        // Offline and notices float as glass toasts, so they never push the content (§9.6).
        Column(
            modifier = Modifier
                .align(Alignment.BottomCenter)
                .padding(bottom = chrome.bottom + 12.dp, start = 20.dp, end = 20.dp),
            horizontalAlignment = Alignment.CenterHorizontally,
            verticalArrangement = Arrangement.spacedBy(8.dp)
        ) {
            if (state.refreshFailed) {
                Toast(
                    message = "Couldn't refresh. Showing saved data.",
                    symbol = FuelstrideSymbols.CloudOff,
                    actionLabel = "Try again",
                    onAction = actions.onRetry
                )
            }
            content.notice?.let { notice ->
                Toast(message = notice, actionLabel = "Dismiss", onAction = actions.onDismissNotice)
            }
        }
    }
}

@Composable
private fun Gutter(content: @Composable () -> Unit) {
    Box(modifier = Modifier.padding(horizontal = 20.dp)) { content() }
}

internal fun sportSymbol(sport: nz.fuelstride.core.model.Sport): ImageVector = when (sport) {
    nz.fuelstride.core.model.Sport.RIDE,
    nz.fuelstride.core.model.Sport.VIRTUAL_RIDE -> FuelstrideSymbols.DirectionsBike

    nz.fuelstride.core.model.Sport.SWIM,
    nz.fuelstride.core.model.Sport.OPEN_WATER_SWIM -> FuelstrideSymbols.Pool

    nz.fuelstride.core.model.Sport.STRENGTH,
    nz.fuelstride.core.model.Sport.HIIT -> FuelstrideSymbols.FitnessCenter

    else -> FuelstrideSymbols.DirectionsRun
}

internal fun statusLabel(status: PlannedWorkoutStatus): String = when (status) {
    PlannedWorkoutStatus.PLANNED -> "Planned"
    PlannedWorkoutStatus.DONE -> "Done"
    PlannedWorkoutStatus.SKIPPED -> "Skipped"
    PlannedWorkoutStatus.MOVED -> "Moved"
}

private const val FADE_MILLIS: Int = 300
private const val REDUCED_MILLIS: Int = 150
