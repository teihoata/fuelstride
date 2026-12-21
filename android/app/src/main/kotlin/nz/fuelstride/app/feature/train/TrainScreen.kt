@file:Suppress("TooManyFunctions")

package nz.fuelstride.app.feature.train

import androidx.compose.foundation.horizontalScroll
import androidx.compose.foundation.layout.Arrangement
import androidx.compose.foundation.layout.Column
import androidx.compose.foundation.layout.PaddingValues
import androidx.compose.foundation.layout.Row
import androidx.compose.foundation.layout.Spacer
import androidx.compose.foundation.layout.fillMaxSize
import androidx.compose.foundation.layout.fillMaxWidth
import androidx.compose.foundation.layout.height
import androidx.compose.foundation.layout.padding
import androidx.compose.foundation.layout.requiredWidth
import androidx.compose.foundation.layout.width
import androidx.compose.foundation.lazy.LazyColumn
import androidx.compose.foundation.rememberScrollState
import androidx.compose.runtime.Composable
import androidx.compose.runtime.LaunchedEffect
import androidx.compose.runtime.getValue
import androidx.compose.runtime.mutableStateOf
import androidx.compose.runtime.remember
import androidx.compose.runtime.saveable.rememberSaveable
import androidx.compose.runtime.setValue
import androidx.compose.ui.Alignment
import androidx.compose.ui.Modifier
import androidx.compose.ui.graphics.vector.ImageVector
import androidx.compose.ui.platform.LocalContext
import androidx.compose.ui.platform.LocalDensity
import androidx.compose.ui.semantics.heading
import androidx.compose.ui.semantics.semantics
import androidx.compose.ui.unit.dp
import androidx.lifecycle.ViewModel
import androidx.lifecycle.ViewModelProvider
import androidx.lifecycle.compose.collectAsStateWithLifecycle
import androidx.lifecycle.viewmodel.compose.viewModel
import androidx.navigation.NavGraphBuilder
import androidx.navigation.compose.composable
import java.time.LocalDate
import java.time.ZoneId
import java.time.format.TextStyle
import java.util.Locale
import kotlin.math.roundToInt
import nz.fuelstride.app.FuelstrideApplication
import nz.fuelstride.app.navigation.TopLevelDestination
import nz.fuelstride.core.formatDistance
import nz.fuelstride.core.formatDuration
import nz.fuelstride.core.model.PlannedWorkout
import nz.fuelstride.core.model.PlannedWorkoutStatus
import nz.fuelstride.core.model.TrainingInsightsResponse
import nz.fuelstride.core.model.Workout
import nz.fuelstride.core.repository.LoadErrorKind
import nz.fuelstride.design.Banner
import nz.fuelstride.design.Button
import nz.fuelstride.design.ButtonStyle
import nz.fuelstride.design.Card
import nz.fuelstride.design.Divider
import nz.fuelstride.design.EmptyState
import nz.fuelstride.design.ErrorState
import nz.fuelstride.design.FuelstrideSymbols
import nz.fuelstride.design.Icon
import nz.fuelstride.design.IconButton
import nz.fuelstride.design.ListGroup
import nz.fuelstride.design.ListRow
import nz.fuelstride.design.Role
import nz.fuelstride.design.Screen
import nz.fuelstride.design.Skeleton
import nz.fuelstride.design.SurfaceLevel
import nz.fuelstride.design.Text
import nz.fuelstride.design.TextRole
import nz.fuelstride.design.TrendChart
import nz.fuelstride.design.WeekDay
import nz.fuelstride.design.WeekStrip
import nz.fuelstride.design.chromeInsets

fun NavGraphBuilder.trainGraph() {
    composable(TopLevelDestination.Train.route) {
        TrainRoute()
    }
}

@Suppress("LongMethod")
@Composable
private fun TrainRoute() {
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
    val state by viewModel.uiState.collectAsStateWithLifecycle()
    val flow by viewModel.planFlow.collectAsStateWithLifecycle()
    var selectedPlannedId by rememberSaveable { mutableStateOf<String?>(null) }
    var selectedWorkoutId by rememberSaveable { mutableStateOf<String?>(null) }
    val content = (state as? TrainUiState.Content)?.data
    val selectedPlanned = selectedPlannedId?.let { id ->
        content?.plan?.weeks?.flatMap { it.days }?.firstOrNull { it.id == id }
    }
    val selectedWorkout = selectedWorkoutId?.let { id -> content?.workouts?.firstOrNull { it.id == id } }
    val zone = remember(container.clock.zone) { container.clock.zone }

    when {
        flow != PlanFlowUi.Idle -> PlanFlowScreen(
            flow = flow,
            zone = zone,
            actions = PlanFlowActions(
                onBack = viewModel::backFromFlow,
                onConfirm = viewModel::confirmGenerate,
                onRetry = viewModel::retryGenerate,
                onAccept = viewModel::acceptProposal,
                onReject = viewModel::rejectProposal
            )
        )

        selectedPlanned != null -> PlannedWorkoutDetailScreen(
            workout = selectedPlanned,
            onBack = { selectedPlannedId = null }
        )

        selectedWorkout != null -> WorkoutDetailScreen(
            workout = selectedWorkout,
            zone = zone,
            onBack = { selectedWorkoutId = null }
        )

        else -> {
            LaunchedEffect(selectedPlannedId, selectedWorkoutId) {
                if (selectedPlannedId != null || selectedWorkoutId != null) {
                    selectedPlannedId = null
                    selectedWorkoutId = null
                }
            }
            TrainScreen(
                state = state,
                actions = TrainActions(
                    onRetry = viewModel::refresh,
                    onSelectDay = viewModel::selectDay,
                    onPreviousWeek = viewModel::previousWeek,
                    onNextWeek = viewModel::nextWeek,
                    onOpenPlanned = { id -> selectedPlannedId = id },
                    onOpenWorkout = { id -> selectedWorkoutId = id },
                    onOpenProposal = viewModel::openProposal,
                    onStartGenerate = viewModel::startGenerate,
                    onDismissNotice = viewModel::dismissNotice
                ),
                zone = zone
            )
        }
    }
}

@Composable
internal fun TrainScreen(
    state: TrainUiState,
    actions: TrainActions,
    modifier: Modifier = Modifier,
    zone: ZoneId = ZoneId.of("Pacific/Auckland")
) {
    Screen(modifier = modifier) {
        when (state) {
            TrainUiState.Loading -> TrainLoading()

            TrainUiState.Empty -> TrainEmpty(onStartGenerate = actions.onStartGenerate)

            is TrainUiState.Error -> TrainError(state = state, onRetry = actions.onRetry)

            is TrainUiState.Content -> TrainContentScreen(
                content = state.data,
                isStale = state.isStale,
                actions = actions,
                zone = zone
            )
        }
    }
}

@Composable
private fun TrainLoading() {
    val chrome = chromeInsets()
    Column(
        modifier = Modifier
            .fillMaxSize()
            .padding(top = chrome.top, bottom = chrome.bottom)
            .padding(16.dp),
        verticalArrangement = Arrangement.spacedBy(12.dp)
    ) {
        Skeleton(
            modifier = Modifier
                .width(140.dp)
                .height(28.dp),
            contentDescription = "Loading training"
        )
        Skeleton(
            modifier = Modifier
                .fillMaxWidth()
                .height(170.dp),
            contentDescription = "Loading plan"
        )
        Skeleton(
            modifier = Modifier
                .fillMaxWidth()
                .height(190.dp),
            contentDescription = "Loading trends"
        )
        Skeleton(
            modifier = Modifier
                .fillMaxWidth()
                .height(140.dp),
            contentDescription = "Loading history"
        )
    }
}

@Composable
private fun TrainEmpty(onStartGenerate: () -> Unit) {
    val chrome = chromeInsets()
    EmptyState(
        title = "No training yet",
        message = "Generate a plan from your goal or connect a source to see your training.",
        symbol = FuelstrideSymbols.DirectionsRun,
        actionLabel = "Generate a plan",
        onAction = onStartGenerate,
        modifier = Modifier.padding(top = chrome.top, bottom = chrome.bottom)
    )
}

@Composable
private fun TrainError(state: TrainUiState.Error, onRetry: () -> Unit) {
    val chrome = chromeInsets()
    val offline = state.kind == LoadErrorKind.OFFLINE
    ErrorState(
        title = if (offline) "You're offline" else "Could not load your training",
        message = if (offline) {
            "Check your connection and try again."
        } else {
            state.message?.takeIf { it.isNotBlank() } ?: "Something went wrong. Try again."
        },
        onRetry = onRetry,
        modifier = Modifier.padding(top = chrome.top, bottom = chrome.bottom)
    )
}

@Suppress("LongMethod")
@Composable
private fun TrainContentScreen(content: TrainContent, isStale: Boolean, actions: TrainActions, zone: ZoneId) {
    val chrome = chromeInsets()
    LazyColumn(
        modifier = Modifier.fillMaxSize(),
        contentPadding = PaddingValues(
            start = 16.dp,
            top = chrome.top + 16.dp,
            end = 16.dp,
            bottom = chrome.bottom + 32.dp
        ),
        verticalArrangement = Arrangement.spacedBy(12.dp)
    ) {
        if (isStale) {
            item(key = "stale") {
                Banner(
                    title = "Showing saved data",
                    message = "You're offline. This may not be up to date.",
                    symbol = FuelstrideSymbols.CloudOff,
                    role = Role.SecondaryContainer
                )
            }
        }
        if (content.notice != null) {
            item(key = "notice") {
                Banner(
                    title = content.notice,
                    symbol = FuelstrideSymbols.Info,
                    actionLabel = "Dismiss",
                    onAction = actions.onDismissNotice
                )
            }
        }
        if (content.pendingProposal != null) {
            item(key = "proposal") {
                Banner(
                    title = "Proposal waiting",
                    message = "${content.pendingProposal.summary} Review it week by week before accepting.",
                    symbol = FuelstrideSymbols.Info,
                    actionLabel = "Review",
                    onAction = { actions.onOpenProposal(content.pendingProposal.id) }
                )
            }
        }
        item(key = "plan") {
            PlanSection(
                content = content,
                actions = actions
            )
        }
        item(key = "calendar") {
            PlanCalendar(weekWorkouts = content.weekWorkouts, actions = actions)
        }
        item(key = "trends") {
            TrendsSection(
                insights = content.insights,
                weeklyVolume = content.weeklyVolume
            )
        }
        item(key = "history") {
            HistorySection(workouts = content.workouts, zone = zone, actions = actions)
        }
    }
}

@Suppress("LongMethod")
@Composable
private fun PlanSection(content: TrainContent, actions: TrainActions) {
    val plan = content.plan
    Column(verticalArrangement = Arrangement.spacedBy(8.dp)) {
        Row(
            modifier = Modifier.fillMaxWidth(),
            verticalAlignment = Alignment.CenterVertically
        ) {
            Text(
                text = "Plan",
                modifier = Modifier
                    .weight(1f)
                    .semantics { heading() },
                role = TextRole.TitleLarge,
                colorRole = Role.OnSurface
            )
            if (plan != null) {
                Button(
                    text = "Regenerate",
                    onClick = actions.onStartGenerate,
                    style = ButtonStyle.Tonal,
                    symbol = FuelstrideSymbols.Refresh
                )
            }
        }
        if (plan == null) {
            Card(tonalLevel = SurfaceLevel.Low) {
                Text(
                    text = "No training plan yet",
                    role = TextRole.TitleSmall,
                    colorRole = Role.OnSurface
                )
                Text(
                    text = "Generate a plan from your goal to get a weekly schedule.",
                    modifier = Modifier.padding(top = 2.dp),
                    role = TextRole.BodySmall,
                    colorRole = Role.OnSurfaceVariant
                )
                Button(
                    text = "Generate plan",
                    onClick = actions.onStartGenerate,
                    modifier = Modifier.padding(top = 12.dp),
                    symbol = FuelstrideSymbols.Add
                )
            }
            return@Column
        }
        Card(tonalLevel = SurfaceLevel.Low) {
            PlanWeekHeader(content, actions)
            val fontScale = LocalDensity.current.fontScale
            val scrollState = rememberScrollState()
            val stripModifier = if (fontScale > LARGE_FONT_SCALE) {
                Modifier
                    .padding(top = 12.dp)
                    .horizontalScroll(scrollState)
                    .requiredWidth(ACCESSIBLE_WEEK_WIDTH)
            } else {
                Modifier.padding(top = 12.dp)
            }
            WeekStrip(
                days = content.weekDays.map { day ->
                    WeekDay(
                        dayLabel = day.dayLabel,
                        dateLabel = day.dateLabel,
                        hasWorkout = day.hasWorkout,
                        isComplete = day.isComplete
                    )
                },
                selectedIndex = content.weekDays.indexOfFirst { it.isSelected }.coerceAtLeast(0),
                onSelect = { index ->
                    content.weekDays.getOrNull(index)?.let { actions.onSelectDay(it.date) }
                },
                modifier = stripModifier,
                label = "Week of ${formatDateLabel(content.weekStart)}"
            )
            if (content.selectedDayWorkouts.isEmpty()) {
                Text(
                    text = "Rest day · No session planned.",
                    modifier = Modifier.padding(top = 12.dp),
                    role = TextRole.BodySmall,
                    colorRole = Role.OnSurfaceVariant
                )
            } else {
                content.selectedDayWorkouts.forEach { workout ->
                    SelectedDayWorkout(
                        workout = workout,
                        onClick = { actions.onOpenPlanned(workout.id) },
                        modifier = Modifier.padding(top = 8.dp)
                    )
                }
            }
        }
    }
}

@Composable
private fun PlanWeekHeader(content: TrainContent, actions: TrainActions) {
    Row(
        modifier = Modifier.fillMaxWidth(),
        verticalAlignment = Alignment.CenterVertically
    ) {
        Column(modifier = Modifier.weight(1f)) {
            val planWeek = content.planWeek
            Text(
                text = if (planWeek != null) {
                    "Week ${planWeek.index} · ${planWeek.focus}"
                } else {
                    "Plan week"
                },
                role = TextRole.TitleSmall,
                colorRole = Role.OnSurface
            )
            val weekLabel = if (content.weekStart == mondayOf(content.today)) {
                "This week"
            } else {
                "Week of ${formatDateLabel(content.weekStart)}"
            }
            Text(
                text = weekLabel,
                modifier = Modifier.padding(top = 2.dp),
                role = TextRole.BodySmall,
                colorRole = Role.OnSurfaceVariant,
                tabularNumbers = true
            )
        }
        IconButton(
            symbol = FuelstrideSymbols.ArrowBack,
            contentDescription = "Previous week",
            onClick = actions.onPreviousWeek
        )
        IconButton(
            symbol = FuelstrideSymbols.ArrowForward,
            contentDescription = "Next week",
            onClick = actions.onNextWeek
        )
    }
}

@Composable
private fun SelectedDayWorkout(workout: PlannedWorkout, onClick: () -> Unit, modifier: Modifier = Modifier) {
    Card(
        modifier = modifier,
        tonalLevel = SurfaceLevel.Container,
        onClick = onClick
    ) {
        Row(verticalAlignment = Alignment.Top) {
            Column(modifier = Modifier.weight(1f)) {
                Text(
                    text = workout.title,
                    role = TextRole.TitleSmall,
                    colorRole = Role.OnSurface
                )
                Text(
                    text = "${sportLabel(workout.sport)} · ${formatDuration(workout.durationMin * 60)} · " +
                        intensityLabel(workout.intensity),
                    modifier = Modifier.padding(top = 2.dp),
                    role = TextRole.BodySmall,
                    colorRole = Role.OnSurfaceVariant,
                    tabularNumbers = true
                )
                if (workout.purpose.isNotBlank()) {
                    Text(
                        text = workout.purpose,
                        modifier = Modifier.padding(top = 4.dp),
                        role = TextRole.BodySmall,
                        colorRole = Role.OnSurfaceVariant
                    )
                }
            }
            Icon(
                symbol = FuelstrideSymbols.ChevronRight,
                contentDescription = "Open planned workout",
                tintRole = Role.OnSurfaceVariant
            )
        }
    }
}

@Composable
private fun PlanCalendar(weekWorkouts: List<PlannedWorkout>, actions: TrainActions) {
    val sorted = weekWorkouts.sortedBy { it.date }
    Column(verticalArrangement = Arrangement.spacedBy(8.dp)) {
        Text(
            text = "Plan calendar",
            modifier = Modifier.semantics { heading() },
            role = TextRole.TitleLarge,
            colorRole = Role.OnSurface
        )
        if (sorted.isEmpty()) {
            Card(tonalLevel = SurfaceLevel.Low) {
                Text(
                    text = "No sessions planned this week.",
                    role = TextRole.BodySmall,
                    colorRole = Role.OnSurfaceVariant
                )
            }
        } else {
            ListGroup {
                sorted.forEachIndexed { index, workout ->
                    if (index > 0) Divider()
                    val date = parseLocalDate(workout.date)
                    val dayLabel = date?.dayOfWeek?.getDisplayName(
                        TextStyle.SHORT,
                        Locale.forLanguageTag("en-NZ")
                    ).orEmpty()
                    val dateLabel = date?.let(::formatDateLabel) ?: workout.date
                    ListRow(
                        headline = workout.title,
                        supportingText = "$dayLabel $dateLabel · ${formatDuration(workout.durationMin * 60)} · " +
                            "${intensityLabel(workout.intensity)} · ${statusLabel(workout.status)}",
                        leadingSymbol = sportSymbol(workout.sport),
                        trailingSymbol = FuelstrideSymbols.ChevronRight,
                        trailingDescription = "Open planned workout",
                        onClick = { actions.onOpenPlanned(workout.id) }
                    )
                }
            }
        }
    }
}

@Suppress("LongMethod")
@Composable
private fun TrendsSection(insights: TrainingInsightsResponse?, weeklyVolume: List<WeeklyVolumePoint>) {
    Column(verticalArrangement = Arrangement.spacedBy(8.dp)) {
        Text(
            text = "Trends",
            modifier = Modifier.semantics { heading() },
            role = TextRole.TitleLarge,
            colorRole = Role.OnSurface
        )
        Card(tonalLevel = SurfaceLevel.Low) {
            Text(text = "Training load", role = TextRole.TitleSmall, colorRole = Role.OnSurface)
            val weeks = insights?.weeks.orEmpty().sortedBy { it.weekStart }
            if (weeks.isEmpty()) {
                Text(
                    text = "No load data yet.",
                    modifier = Modifier.padding(top = 4.dp),
                    role = TextRole.BodySmall,
                    colorRole = Role.OnSurfaceVariant
                )
            } else {
                Text(
                    text = "Average ${formatLoad(insights?.averageWeeklyLoad ?: 0.0)} a week",
                    modifier = Modifier.padding(top = 2.dp),
                    role = TextRole.BodySmall,
                    colorRole = Role.OnSurfaceVariant,
                    tabularNumbers = true
                )
                TrendChart(
                    values = weeks.map { it.load.toFloat() },
                    modifier = Modifier.padding(top = 12.dp),
                    label = "Training load",
                    valueFormatter = { formatLoad(it.toDouble()) }
                )
                Row(
                    modifier = Modifier
                        .fillMaxWidth()
                        .padding(top = 6.dp),
                    horizontalArrangement = Arrangement.SpaceBetween
                ) {
                    Text(
                        text = parseLocalDate(weeks.first().weekStart)?.let(::formatDateLabel).orEmpty(),
                        role = TextRole.LabelSmall,
                        colorRole = Role.OnSurfaceVariant,
                        tabularNumbers = true
                    )
                    Text(
                        text = parseLocalDate(weeks.last().weekStart)?.let(::formatDateLabel).orEmpty(),
                        role = TextRole.LabelSmall,
                        colorRole = Role.OnSurfaceVariant,
                        tabularNumbers = true
                    )
                }
                val plannedLoads = weeks.mapNotNull { it.plannedLoad }
                if (plannedLoads.isNotEmpty()) {
                    Text(
                        text = "Planned load ${formatLoad(plannedLoads.last())} for the latest week.",
                        modifier = Modifier.padding(top = 6.dp),
                        role = TextRole.BodySmall,
                        colorRole = Role.OnSurfaceVariant,
                        tabularNumbers = true
                    )
                }
            }
        }
        Card(tonalLevel = SurfaceLevel.Low) {
            Text(text = "Weekly volume", role = TextRole.TitleSmall, colorRole = Role.OnSurface)
            if (weeklyVolume.isEmpty()) {
                Text(
                    text = "No completed workouts in the last eight weeks.",
                    modifier = Modifier.padding(top = 4.dp),
                    role = TextRole.BodySmall,
                    colorRole = Role.OnSurfaceVariant
                )
            } else {
                Text(
                    text = "Minutes trained each week",
                    modifier = Modifier.padding(top = 2.dp),
                    role = TextRole.BodySmall,
                    colorRole = Role.OnSurfaceVariant
                )
                TrendChart(
                    values = weeklyVolume.map { it.minutes.toFloat() },
                    modifier = Modifier.padding(top = 12.dp),
                    label = "Weekly volume",
                    valueFormatter = { "${it.roundToInt()} min" },
                    role = Role.Secondary
                )
                Row(
                    modifier = Modifier
                        .fillMaxWidth()
                        .padding(top = 6.dp),
                    horizontalArrangement = Arrangement.SpaceBetween
                ) {
                    Text(
                        text = formatDateLabel(weeklyVolume.first().weekStart),
                        role = TextRole.LabelSmall,
                        colorRole = Role.OnSurfaceVariant,
                        tabularNumbers = true
                    )
                    Text(
                        text = formatDateLabel(weeklyVolume.last().weekStart),
                        role = TextRole.LabelSmall,
                        colorRole = Role.OnSurfaceVariant,
                        tabularNumbers = true
                    )
                }
            }
        }
    }
}

@Composable
private fun HistorySection(workouts: List<Workout>, zone: ZoneId, actions: TrainActions) {
    Column(verticalArrangement = Arrangement.spacedBy(8.dp)) {
        Text(
            text = "History",
            modifier = Modifier.semantics { heading() },
            role = TextRole.TitleLarge,
            colorRole = Role.OnSurface
        )
        if (workouts.isEmpty()) {
            Card(tonalLevel = SurfaceLevel.Low) {
                Text(
                    text = "No workouts yet",
                    role = TextRole.TitleSmall,
                    colorRole = Role.OnSurface
                )
                Text(
                    text = "Completed workouts from your sources will appear here.",
                    modifier = Modifier.padding(top = 2.dp),
                    role = TextRole.BodySmall,
                    colorRole = Role.OnSurfaceVariant
                )
            }
        } else {
            ListGroup {
                workouts.forEachIndexed { index, workout ->
                    if (index > 0) Divider()
                    val date = workoutLocalDate(workout, zone)?.let(::formatDateLabel) ?: workout.startTime.take(10)
                    val main = workout.distanceM?.let { formatDistance(it) } ?: formatDuration(workout.durationS)
                    ListRow(
                        headline = "${sportLabel(workout.sport)} · $main",
                        supportingText = "$date · ${formatDuration(workout.durationS)} · " +
                            sourceAttribution(workout),
                        leadingSymbol = sportSymbol(workout.sport),
                        trailingSymbol = FuelstrideSymbols.ChevronRight,
                        trailingDescription = "Open workout",
                        onClick = { actions.onOpenWorkout(workout.id) }
                    )
                }
            }
        }
    }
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

internal const val LARGE_FONT_SCALE: Float = 1.5f

@Suppress("MagicNumber")
private val ACCESSIBLE_WEEK_WIDTH = 504.dp
