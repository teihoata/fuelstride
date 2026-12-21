@file:Suppress("TooManyFunctions")

package nz.fuelstride.app.feature.today

import androidx.compose.foundation.layout.Arrangement
import androidx.compose.foundation.layout.Column
import androidx.compose.foundation.layout.PaddingValues
import androidx.compose.foundation.layout.Row
import androidx.compose.foundation.layout.Spacer
import androidx.compose.foundation.layout.fillMaxSize
import androidx.compose.foundation.layout.fillMaxWidth
import androidx.compose.foundation.layout.height
import androidx.compose.foundation.layout.padding
import androidx.compose.foundation.layout.size
import androidx.compose.foundation.layout.width
import androidx.compose.foundation.lazy.LazyColumn
import androidx.compose.material3.CircularProgressIndicator
import androidx.compose.runtime.Composable
import androidx.compose.runtime.getValue
import androidx.compose.runtime.remember
import androidx.compose.ui.Alignment
import androidx.compose.ui.Modifier
import androidx.compose.ui.platform.LocalContext
import androidx.compose.ui.res.stringResource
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
import java.time.LocalTime
import java.time.format.TextStyle
import java.util.Locale
import kotlin.math.roundToInt
import nz.fuelstride.app.FuelstrideApplication
import nz.fuelstride.app.R
import nz.fuelstride.app.feature.train.sourceAttribution
import nz.fuelstride.app.feature.train.sportLabel
import nz.fuelstride.app.navigation.TopLevelDestination
import nz.fuelstride.core.formatDistance
import nz.fuelstride.core.formatDuration
import nz.fuelstride.core.formatEnergy
import nz.fuelstride.core.model.DayType
import nz.fuelstride.core.model.EnergyUnit
import nz.fuelstride.core.model.PlannedWorkout
import nz.fuelstride.core.model.PlannedWorkoutStatus
import nz.fuelstride.core.model.ReadinessDriverKey
import nz.fuelstride.core.model.Workout
import nz.fuelstride.core.repository.LoadErrorKind
import nz.fuelstride.design.Banner
import nz.fuelstride.design.Button
import nz.fuelstride.design.ButtonStyle
import nz.fuelstride.design.Card
import nz.fuelstride.design.EmptyState
import nz.fuelstride.design.ErrorState
import nz.fuelstride.design.FuelstrideSymbols
import nz.fuelstride.design.Icon
import nz.fuelstride.design.MacroBar
import nz.fuelstride.design.Ring
import nz.fuelstride.design.Role
import nz.fuelstride.design.Screen
import nz.fuelstride.design.Skeleton
import nz.fuelstride.design.Text
import nz.fuelstride.design.TextRole
import nz.fuelstride.design.chromeInsets
import nz.fuelstride.design.rememberFuelstrideHaptics

fun NavGraphBuilder.todayGraph() {
    composable(TopLevelDestination.Today.route) {
        TodayRoute()
    }
}

@Composable
private fun TodayRoute() {
    val application = LocalContext.current.applicationContext as FuelstrideApplication
    val container = application.container
    val factory = remember(container) {
        object : ViewModelProvider.Factory {
            @Suppress("UNCHECKED_CAST")
            override fun <T : ViewModel> create(modelClass: Class<T>): T {
                val clock = container.clock
                return TodayViewModel(
                    data = container.todayDataSource,
                    zone = clock.zone,
                    today = { LocalDate.now(clock) },
                    hour = { LocalTime.now(clock).hour }
                ) as T
            }
        }
    }
    val viewModel: TodayViewModel = viewModel(factory = factory)
    val state by viewModel.uiState.collectAsStateWithLifecycle()
    TodayScreen(
        state = state,
        actions = TodayActions(
            onRetry = viewModel::refresh,
            onDone = viewModel::markDone,
            onSkip = viewModel::skipWorkout,
            onDismissNotice = viewModel::dismissNotice
        )
    )
}

@Composable
internal fun TodayScreen(state: TodayUiState, actions: TodayActions, modifier: Modifier = Modifier) {
    Screen(modifier = modifier) {
        when (state) {
            TodayUiState.Loading -> TodayLoading()

            TodayUiState.Empty -> TodayEmpty(onRetry = actions.onRetry)

            is TodayUiState.Error -> TodayError(state = state, onRetry = actions.onRetry)

            is TodayUiState.Content -> TodayContentScreen(
                content = state.data,
                isStale = state.isStale,
                actions = actions
            )
        }
    }
}

@Composable
private fun TodayLoading() {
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
                .width(200.dp)
                .height(32.dp),
            contentDescription = "Loading today"
        )
        Skeleton(
            modifier = Modifier
                .width(140.dp)
                .height(18.dp),
            contentDescription = "Loading date"
        )
        Spacer(modifier = Modifier.height(4.dp))
        Skeleton(
            modifier = Modifier
                .fillMaxWidth()
                .height(150.dp),
            contentDescription = "Loading readiness"
        )
        Skeleton(
            modifier = Modifier
                .fillMaxWidth()
                .height(150.dp),
            contentDescription = "Loading workout"
        )
        Skeleton(
            modifier = Modifier
                .fillMaxWidth()
                .height(190.dp),
            contentDescription = "Loading fuel"
        )
    }
}

@Composable
private fun TodayEmpty(onRetry: () -> Unit) {
    val chrome = chromeInsets()
    EmptyState(
        title = "Nothing to show today",
        message = "Connect a health source or generate a training plan to see your day here.",
        symbol = FuelstrideSymbols.Today,
        actionLabel = "Refresh",
        onAction = onRetry,
        modifier = Modifier.padding(top = chrome.top, bottom = chrome.bottom)
    )
}

@Composable
private fun TodayError(state: TodayUiState.Error, onRetry: () -> Unit) {
    val chrome = chromeInsets()
    val offline = state.kind == LoadErrorKind.OFFLINE
    ErrorState(
        title = if (offline) "You're offline" else "Could not load your day",
        message = if (offline) {
            "Check your connection and try again."
        } else {
            state.message?.takeIf { it.isNotBlank() } ?: "Something went wrong. Try again."
        },
        onRetry = onRetry,
        modifier = Modifier.padding(top = chrome.top, bottom = chrome.bottom)
    )
}

@Composable
private fun TodayContentScreen(content: TodayContent, isStale: Boolean, actions: TodayActions) {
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
        item(key = "header") { TodayHeader(content.date, content.greeting) }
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
        if (content.waitingProposals.isNotEmpty()) {
            item(key = "proposals") {
                ProposalsWaitingBanner(content.waitingProposals.size, content.waitingProposals.first().summary)
            }
        }
        item(key = "readiness") { ReadinessCard(content.readiness) }
        item(key = "workout") {
            TodayWorkoutCard(
                workout = content.workout,
                onDone = actions.onDone,
                onSkip = actions.onSkip
            )
        }
        item(key = "fuel") { FuelCard(content.fuel, content.energyUnit) }
        item(key = "sync") { SyncStatusRow(content.lastSyncLabel, isStale) }
    }
}

@Composable
private fun TodayHeader(date: LocalDate, greeting: String) {
    val dayName = date.dayOfWeek.getDisplayName(TextStyle.FULL, Locale.forLanguageTag("en-NZ"))
    Column(modifier = Modifier.fillMaxWidth()) {
        Text(
            text = greeting,
            modifier = Modifier.semantics { heading() },
            role = TextRole.HeadlineMedium,
            colorRole = Role.OnSurface
        )
        Text(
            text = "$dayName ${nz.fuelstride.app.feature.train.formatDateLabel(date)}",
            modifier = Modifier.padding(top = 2.dp),
            role = TextRole.BodyMedium,
            colorRole = Role.OnSurfaceVariant,
            tabularNumbers = true
        )
    }
}

@Composable
private fun ProposalsWaitingBanner(count: Int, summary: String) {
    val title = if (count == 1) "Proposal waiting" else "$count proposals waiting"
    val more = if (count > 1) " and ${count - 1} more" else ""
    val trimmed = summary.trimEnd('.', ' ')
    Banner(
        title = title,
        message = "$trimmed$more. Review ${if (count == 1) "it" else "them"} in Train.",
        symbol = FuelstrideSymbols.Info
    )
}

@Suppress("LongMethod")
@Composable
private fun ReadinessCard(readiness: ReadinessUi) {
    Card(tonalLevel = nz.fuelstride.design.SurfaceLevel.Low) {
        Text(text = "Readiness", role = TextRole.TitleMedium, colorRole = Role.OnSurface)
        when (readiness) {
            is ReadinessUi.Ready -> Row(
                modifier = Modifier
                    .fillMaxWidth()
                    .padding(top = 12.dp),
                verticalAlignment = Alignment.CenterVertically,
                horizontalArrangement = Arrangement.spacedBy(16.dp)
            ) {
                Ring(
                    progress = readiness.score / 100f,
                    label = "Readiness score",
                    valueText = readiness.score.toString(),
                    caption = "of 100",
                    size = 96.dp,
                    strokeWidth = 10.dp
                )
                Column(
                    modifier = Modifier.weight(1f),
                    verticalArrangement = Arrangement.spacedBy(4.dp)
                ) {
                    readiness.drivers.forEach { driver ->
                        Row(
                            modifier = Modifier.fillMaxWidth(),
                            horizontalArrangement = Arrangement.spacedBy(8.dp),
                            verticalAlignment = Alignment.CenterVertically
                        ) {
                            Text(
                                text = driver.label,
                                modifier = Modifier.weight(1f),
                                role = TextRole.BodySmall,
                                colorRole = Role.OnSurfaceVariant
                            )
                            Text(
                                text = signedContribution(driver.contribution),
                                role = TextRole.LabelLarge,
                                colorRole = if (driver.contribution >= 0) Role.Primary else Role.Tertiary,
                                maxLines = 1,
                                tabularNumbers = true
                            )
                        }
                    }
                    if (readiness.drivers.isEmpty()) {
                        Text(
                            text = "Built from sleep, HRV, resting heart rate and recent load.",
                            role = TextRole.BodySmall,
                            colorRole = Role.OnSurfaceVariant
                        )
                    }
                }
            }

            is ReadinessUi.NotEnough -> Row(
                modifier = Modifier
                    .fillMaxWidth()
                    .padding(top = 8.dp),
                horizontalArrangement = Arrangement.spacedBy(12.dp),
                verticalAlignment = Alignment.Top
            ) {
                Icon(
                    symbol = FuelstrideSymbols.Info,
                    contentDescription = null,
                    tintRole = Role.OnSurfaceVariant
                )
                Column(modifier = Modifier.weight(1f)) {
                    Text(
                        text = "Not enough data yet",
                        role = TextRole.TitleSmall,
                        colorRole = Role.OnSurface
                    )
                    val detail = if (readiness.missing.isNotEmpty()) {
                        "Still needed: ${readiness.missing.joinToString(", ")}."
                    } else {
                        "Readiness needs at least 7 days of sleep, heart rate and training data."
                    }
                    Text(
                        text = detail,
                        modifier = Modifier.padding(top = 2.dp),
                        role = TextRole.BodySmall,
                        colorRole = Role.OnSurfaceVariant
                    )
                }
            }
        }
    }
}

@Suppress("LongMethod")
@Composable
private fun TodayWorkoutCard(workout: TodayWorkoutUi, onDone: (String) -> Unit, onSkip: (String) -> Unit) {
    val haptics = rememberFuelstrideHaptics()
    Card(tonalLevel = nz.fuelstride.design.SurfaceLevel.Low) {
        Text(text = "Today's workout", role = TextRole.TitleMedium, colorRole = Role.OnSurface)
        val planned = workout.planned
        if (planned == null) {
            if (workout.completedToday.isNotEmpty()) {
                Text(
                    text = "Completed today",
                    modifier = Modifier.padding(top = 8.dp),
                    role = TextRole.TitleSmall,
                    colorRole = Role.Primary
                )
                WorkoutSummary(workout.completedToday.first(), modifier = Modifier.padding(top = 4.dp))
            } else {
                Text(
                    text = "Rest day",
                    modifier = Modifier.padding(top = 8.dp),
                    role = TextRole.TitleSmall,
                    colorRole = Role.OnSurface
                )
                Text(
                    text = "No workout planned today.",
                    modifier = Modifier.padding(top = 2.dp),
                    role = TextRole.BodySmall,
                    colorRole = Role.OnSurfaceVariant
                )
            }
            return@Card
        }
        PlannedWorkoutHeader(planned, modifier = Modifier.padding(top = 8.dp))
        when (planned.status) {
            PlannedWorkoutStatus.PLANNED -> PlannedActions(workout, planned, onDone, onSkip, haptics)

            PlannedWorkoutStatus.DONE -> {
                val completed = workout.completed
                if (completed != null) {
                    WorkoutSummary(completed, modifier = Modifier.padding(top = 8.dp))
                } else {
                    Text(
                        text = "Marked done.",
                        modifier = Modifier.padding(top = 8.dp),
                        role = TextRole.BodySmall,
                        colorRole = Role.OnSurfaceVariant
                    )
                }
            }

            PlannedWorkoutStatus.SKIPPED -> Text(
                text = "Skipped for today.",
                modifier = Modifier.padding(top = 8.dp),
                role = TextRole.BodySmall,
                colorRole = Role.OnSurfaceVariant
            )

            PlannedWorkoutStatus.MOVED -> Text(
                text = "Moved to another day.",
                modifier = Modifier.padding(top = 8.dp),
                role = TextRole.BodySmall,
                colorRole = Role.OnSurfaceVariant
            )
        }
    }
}

@Composable
private fun PlannedWorkoutHeader(planned: PlannedWorkout, modifier: Modifier = Modifier) {
    Column(modifier = modifier) {
        Text(
            text = planned.title,
            role = TextRole.TitleSmall,
            colorRole = Role.OnSurface
        )
        Text(
            text = "${sportLabel(planned.sport)} · ${formatDuration(planned.durationMin * 60)} · " +
                nz.fuelstride.app.feature.train.intensityLabel(planned.intensity),
            modifier = Modifier.padding(top = 2.dp),
            role = TextRole.BodySmall,
            colorRole = Role.OnSurfaceVariant,
            tabularNumbers = true
        )
        if (planned.purpose.isNotBlank()) {
            Text(
                text = planned.purpose,
                modifier = Modifier.padding(top = 4.dp),
                role = TextRole.BodySmall,
                colorRole = Role.OnSurfaceVariant
            )
        }
    }
}

@Composable
private fun PlannedActions(
    workout: TodayWorkoutUi,
    planned: PlannedWorkout,
    onDone: (String) -> Unit,
    onSkip: (String) -> Unit,
    haptics: nz.fuelstride.design.FuelstrideHaptics
) {
    Row(
        modifier = Modifier
            .fillMaxWidth()
            .padding(top = 12.dp),
        horizontalArrangement = Arrangement.spacedBy(8.dp),
        verticalAlignment = Alignment.CenterVertically
    ) {
        Button(
            text = "Done",
            onClick = {
                haptics.success()
                onDone(planned.id)
            },
            modifier = Modifier.weight(1f),
            symbol = FuelstrideSymbols.CheckCircle,
            enabled = !workout.isSubmitting
        )
        Button(
            text = "Skip",
            onClick = {
                haptics.selection()
                onSkip(planned.id)
            },
            modifier = Modifier.weight(1f),
            style = ButtonStyle.Outlined,
            symbol = FuelstrideSymbols.Cancel,
            enabled = !workout.isSubmitting
        )
    }
    if (workout.isSubmitting) {
        Row(
            modifier = Modifier.padding(top = 8.dp),
            verticalAlignment = Alignment.CenterVertically,
            horizontalArrangement = Arrangement.spacedBy(8.dp)
        ) {
            CircularProgressIndicator(
                modifier = Modifier.size(16.dp),
                strokeWidth = 2.dp
            )
            Text(
                text = "Saving…",
                role = TextRole.BodySmall,
                colorRole = Role.OnSurfaceVariant
            )
        }
    }
}

@Composable
private fun WorkoutSummary(workout: Workout, modifier: Modifier = Modifier) {
    Column(modifier = modifier) {
        Text(
            text = "${sportLabel(workout.sport)} · ${formatDuration(workout.durationS)}" +
                (workout.distanceM?.let { " · ${formatDistance(it)}" } ?: ""),
            role = TextRole.TitleSmall,
            colorRole = Role.OnSurface,
            tabularNumbers = true
        )
        val heartRate = workout.avgHr?.let { " · Avg HR ${it.roundToInt()} bpm" }.orEmpty()
        Text(
            text = "${sourceAttribution(workout)}$heartRate",
            modifier = Modifier.padding(top = 2.dp),
            role = TextRole.BodySmall,
            colorRole = Role.OnSurfaceVariant
        )
    }
}

@Suppress("LongMethod")
@Composable
private fun FuelCard(fuel: FuelUi, energyUnit: EnergyUnit) {
    Card(tonalLevel = nz.fuelstride.design.SurfaceLevel.Low) {
        Text(text = "Fuel", role = TextRole.TitleMedium, colorRole = Role.OnSurface)
        val targets = fuel.targets
        if (targets == null) {
            Text(
                text = "No nutrition targets yet.",
                modifier = Modifier.padding(top = 8.dp),
                role = TextRole.TitleSmall,
                colorRole = Role.OnSurface
            )
            Text(
                text = "Add your profile in Settings to get daily targets.",
                modifier = Modifier.padding(top = 2.dp),
                role = TextRole.BodySmall,
                colorRole = Role.OnSurfaceVariant
            )
            return@Card
        }
        Row(
            modifier = Modifier
                .fillMaxWidth()
                .padding(top = 8.dp),
            horizontalArrangement = Arrangement.SpaceBetween,
            verticalAlignment = Alignment.CenterVertically
        ) {
            Text(
                text = "${dayTypeLabel(fuel.dayType)} day",
                role = TextRole.LabelLarge,
                colorRole = Role.Primary
            )
            Text(
                text = formatEnergy(targets.energyKJ, energyUnit),
                role = TextRole.TitleMedium,
                colorRole = Role.OnSurface,
                tabularNumbers = true
            )
        }
        MacroBar(
            proteinG = targets.proteinG.toFloat(),
            carbsG = targets.carbsG.toFloat(),
            fatG = targets.fatG.toFloat(),
            modifier = Modifier.padding(top = 12.dp),
            label = "Today's macro targets"
        )
        Text(
            text = "Fibre ${targets.fibreG.roundToInt()} g · Fluid ${formatFluid(targets.fluidMl)}",
            modifier = Modifier.padding(top = 8.dp),
            role = TextRole.BodySmall,
            colorRole = Role.OnSurfaceVariant,
            tabularNumbers = true
        )
        if (fuel.meals.isNotEmpty()) {
            Column(
                modifier = Modifier.padding(top = 12.dp),
                verticalArrangement = Arrangement.spacedBy(4.dp)
            ) {
                fuel.meals.forEach { meal ->
                    val servings = if (meal.servings != 1.0) " ×${formatServings(meal.servings)}" else ""
                    Text(
                        text = "${nz.fuelstride.app.feature.train.mealSlotLabel(meal.slot)} · " +
                            "${meal.title}$servings",
                        role = TextRole.BodyMedium,
                        colorRole = Role.OnSurface
                    )
                }
            }
        } else {
            Text(
                text = if (fuel.hasMealPlan) {
                    "No meals planned today. Plan your week in Fuel."
                } else {
                    "No meal plan yet. Plan your week in Fuel."
                },
                modifier = Modifier.padding(top = 12.dp),
                role = TextRole.BodySmall,
                colorRole = Role.OnSurfaceVariant
            )
        }
    }
}

@Composable
private fun SyncStatusRow(label: String, isStale: Boolean) {
    Row(
        modifier = Modifier
            .fillMaxWidth()
            .padding(horizontal = 4.dp, vertical = 4.dp),
        verticalAlignment = Alignment.CenterVertically,
        horizontalArrangement = Arrangement.spacedBy(8.dp)
    ) {
        Icon(
            symbol = if (isStale) FuelstrideSymbols.CloudOff else FuelstrideSymbols.Refresh,
            contentDescription = null,
            size = 18.dp,
            tintRole = Role.OnSurfaceVariant
        )
        Text(
            text = label,
            role = TextRole.BodySmall,
            colorRole = Role.OnSurfaceVariant,
            tabularNumbers = true
        )
    }
}

private fun signedContribution(value: Double): String {
    val rounded = value.roundToInt()
    return if (rounded > 0) "+$rounded" else rounded.toString()
}

private fun dayTypeLabel(dayType: DayType?): String = when (dayType) {
    DayType.REST -> "Rest"
    DayType.EASY -> "Easy"
    DayType.HARD -> "Hard"
    DayType.LONG -> "Long"
    null -> "Training"
}

private fun formatFluid(ml: Double): String = if (ml >= MILLILITRES_PER_LITRE) {
    String.format(Locale.ROOT, "%.1f L", ml / MILLILITRES_PER_LITRE)
} else {
    "${ml.roundToInt()} ml"
}

private fun formatServings(servings: Double): String = if (servings ==
    servings.toLong().toDouble()
) {
    servings.toLong().toString()
} else {
    String.format(Locale.ROOT, "%.1f", servings)
}

private const val MILLILITRES_PER_LITRE: Double = 1000.0
