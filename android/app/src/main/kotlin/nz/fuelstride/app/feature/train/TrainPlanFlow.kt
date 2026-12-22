package nz.fuelstride.app.feature.train

import androidx.compose.foundation.layout.Arrangement
import androidx.compose.foundation.layout.Box
import androidx.compose.foundation.layout.Column
import androidx.compose.foundation.layout.PaddingValues
import androidx.compose.foundation.layout.Row
import androidx.compose.foundation.layout.fillMaxSize
import androidx.compose.foundation.layout.fillMaxWidth
import androidx.compose.foundation.layout.padding
import androidx.compose.foundation.layout.size
import androidx.compose.foundation.lazy.LazyColumn
import androidx.compose.foundation.lazy.items
import androidx.compose.material3.CircularProgressIndicator
import androidx.compose.runtime.Composable
import androidx.compose.ui.Alignment
import androidx.compose.ui.Modifier
import androidx.compose.ui.text.style.TextAlign
import androidx.compose.ui.unit.dp
import java.time.DayOfWeek
import java.time.ZoneId
import java.time.format.TextStyle
import java.util.Locale
import nz.fuelstride.core.formatDuration
import nz.fuelstride.core.model.Goal
import nz.fuelstride.core.model.PlanWeek
import nz.fuelstride.core.model.PlannedWorkout
import nz.fuelstride.core.model.TrainingPlan
import nz.fuelstride.design.Banner
import nz.fuelstride.design.Button
import nz.fuelstride.design.ButtonStyle
import nz.fuelstride.design.Card
import nz.fuelstride.design.Divider
import nz.fuelstride.design.EmptyState
import nz.fuelstride.design.ErrorState
import nz.fuelstride.design.FuelstrideSymbols
import nz.fuelstride.design.Role
import nz.fuelstride.design.Screen
import nz.fuelstride.design.SurfaceLevel
import nz.fuelstride.design.Text
import nz.fuelstride.design.TextRole
import nz.fuelstride.design.chromeInsets

@Composable
internal fun PlanFlowScreen(flow: PlanFlowUi, zone: ZoneId, actions: PlanFlowActions, modifier: Modifier = Modifier) {
    Screen(modifier = modifier) {
        when (flow) {
            PlanFlowUi.Idle -> Unit
            PlanFlowUi.NoGoal -> NoGoalScreen(actions)
            is PlanFlowUi.GoalSummary -> GoalSummaryScreen(flow, actions)
            is PlanFlowUi.Progress -> ProgressScreen(flow, actions)
            is PlanFlowUi.Review -> ReviewScreen(flow, zone, actions)
            is PlanFlowUi.Failed -> FailedScreen(flow, actions)
        }
    }
}

@Composable
private fun NoGoalScreen(actions: PlanFlowActions) {
    val chrome = chromeInsets()
    Column(
        modifier = Modifier
            .fillMaxSize()
            .padding(top = chrome.top + 8.dp, bottom = chrome.bottom),
        horizontalAlignment = Alignment.CenterHorizontally
    ) {
        Box(
            modifier = Modifier
                .fillMaxWidth()
                .padding(horizontal = 8.dp)
        ) {
            DetailTopBar(title = "Generate plan", onBack = actions.onBack)
        }
        EmptyState(
            title = "No active goal",
            message = "Add a goal in onboarding before generating a training plan.",
            symbol = FuelstrideSymbols.Today,
            actionLabel = "Go back",
            onAction = actions.onBack,
            modifier = Modifier.weight(1f)
        )
    }
}

@Composable
private fun GoalSummaryScreen(flow: PlanFlowUi.GoalSummary, actions: PlanFlowActions) {
    val chrome = chromeInsets()
    val title = if (flow.hasActivePlan) "Regenerate plan" else "Generate plan"
    LazyColumn(
        modifier = Modifier.fillMaxSize(),
        contentPadding = PaddingValues(
            start = 16.dp,
            top = chrome.top + 8.dp,
            end = 16.dp,
            bottom = chrome.bottom + 32.dp
        ),
        verticalArrangement = Arrangement.spacedBy(12.dp)
    ) {
        item(key = "bar") { DetailTopBar(title = title, onBack = actions.onBack) }
        item(key = "note") {
            Banner(
                title = "Your current plan stays active",
                message = "Nothing changes until you accept the new plan. We use your goal and " +
                    "recent training to build it.",
                symbol = FuelstrideSymbols.Info
            )
        }
        item(key = "goal") { GoalCard(flow.goal) }
        item(key = "actions") {
            Column(verticalArrangement = Arrangement.spacedBy(8.dp)) {
                Button(
                    text = "Generate plan",
                    onClick = actions.onConfirm,
                    modifier = Modifier.fillMaxWidth(),
                    symbol = FuelstrideSymbols.Refresh
                )
                Button(
                    text = "Cancel",
                    onClick = actions.onBack,
                    modifier = Modifier.fillMaxWidth(),
                    style = ButtonStyle.Text
                )
            }
        }
    }
}

@Suppress("LongMethod")
@Composable
private fun GoalCard(goal: Goal) {
    Card(tonalLevel = SurfaceLevel.Low) {
        Text(
            text = "Your goal",
            role = TextRole.LabelLarge,
            colorRole = Role.Primary
        )
        Text(
            text = goal.title,
            modifier = Modifier.padding(top = 4.dp),
            role = TextRole.HeadlineSmall,
            colorRole = Role.OnSurface
        )
        val kind = listOfNotNull(
            goalKindLabel(goal.kind),
            goal.sport?.let(::sportLabel)
        ).joinToString(" · ")
        Text(
            text = kind,
            modifier = Modifier.padding(top = 4.dp),
            role = TextRole.BodyMedium,
            colorRole = Role.OnSurfaceVariant
        )
        goal.targetDate?.let { raw ->
            val formatted = parseLocalDate(raw)?.let(::formatDateLabel) ?: raw.take(10)
            Text(
                text = "Target date $formatted",
                modifier = Modifier.padding(top = 4.dp),
                role = TextRole.BodyMedium,
                colorRole = Role.OnSurfaceVariant,
                tabularNumbers = true
            )
        }
        Text(
            text = "${goal.availability.daysPerWeek} days a week",
            modifier = Modifier.padding(top = 8.dp),
            role = TextRole.BodyMedium,
            colorRole = Role.OnSurface,
            tabularNumbers = true
        )
        val minutes = availabilityMinutes(goal)
        if (minutes.isNotBlank()) {
            Text(
                text = minutes,
                modifier = Modifier.padding(top = 2.dp),
                role = TextRole.BodySmall,
                colorRole = Role.OnSurfaceVariant,
                tabularNumbers = true
            )
        }
        if (goal.constraints.isNotEmpty()) {
            Divider(modifier = Modifier.padding(vertical = 10.dp))
            Text(
                text = "Constraints",
                role = TextRole.LabelLarge,
                colorRole = Role.OnSurfaceVariant
            )
            goal.constraints.forEach { constraint ->
                Text(
                    text = "• $constraint",
                    modifier = Modifier.padding(top = 4.dp),
                    role = TextRole.BodyMedium,
                    colorRole = Role.OnSurface
                )
            }
        }
    }
}

@Suppress("MagicNumber")
private fun availabilityMinutes(goal: Goal): String {
    val dayNames = mapOf(
        DayOfWeek.MONDAY to "Mon",
        DayOfWeek.TUESDAY to "Tue",
        DayOfWeek.WEDNESDAY to "Wed",
        DayOfWeek.THURSDAY to "Thu",
        DayOfWeek.FRIDAY to "Fri",
        DayOfWeek.SATURDAY to "Sat",
        DayOfWeek.SUNDAY to "Sun"
    )
    return goal.availability.minutesPerDay.mapIndexedNotNull { index, minutes ->
        if (minutes <= 0) {
            null
        } else {
            val day = DayOfWeek.of((index + 1).coerceIn(1, 7))
            "${dayNames[day]} $minutes min"
        }
    }.joinToString(" · ")
}

@Composable
private fun ProgressScreen(flow: PlanFlowUi.Progress, actions: PlanFlowActions) {
    val chrome = chromeInsets()
    Column(
        modifier = Modifier
            .fillMaxSize()
            .padding(top = chrome.top + 8.dp, bottom = chrome.bottom + 8.dp)
            .padding(horizontal = 8.dp)
    ) {
        DetailTopBar(title = "Generate plan", onBack = actions.onBack)
        Column(
            modifier = Modifier
                .weight(1f)
                .fillMaxWidth()
                .padding(horizontal = 24.dp),
            verticalArrangement = Arrangement.Center,
            horizontalAlignment = Alignment.CenterHorizontally
        ) {
            CircularProgressIndicator(
                modifier = Modifier.size(56.dp),
                strokeWidth = 4.dp
            )
            Text(
                text = "Building your plan",
                modifier = Modifier.padding(top = 20.dp),
                role = TextRole.TitleLarge,
                colorRole = Role.OnSurface,
                textAlign = TextAlign.Center
            )
            Text(
                text = flow.message,
                modifier = Modifier.padding(top = 8.dp),
                role = TextRole.BodyMedium,
                colorRole = Role.OnSurfaceVariant,
                textAlign = TextAlign.Center
            )
            Text(
                text = "This can take a minute. Your current plan stays unchanged until you accept.",
                modifier = Modifier.padding(top = 12.dp),
                role = TextRole.BodySmall,
                colorRole = Role.OnSurfaceVariant,
                textAlign = TextAlign.Center
            )
        }
        Button(
            text = "Cancel",
            onClick = actions.onBack,
            modifier = Modifier.fillMaxWidth(),
            style = ButtonStyle.Outlined
        )
    }
}

@Suppress("LongMethod")
@Composable
private fun ReviewScreen(flow: PlanFlowUi.Review, zone: ZoneId, actions: PlanFlowActions) {
    val chrome = chromeInsets()
    val plan = flow.plan
    LazyColumn(
        modifier = Modifier.fillMaxSize(),
        contentPadding = PaddingValues(
            start = 16.dp,
            top = chrome.top + 8.dp,
            end = 16.dp,
            bottom = chrome.bottom + 32.dp
        ),
        verticalArrangement = Arrangement.spacedBy(12.dp)
    ) {
        item(key = "bar") { DetailTopBar(title = "Review proposal", onBack = actions.onBack) }
        if (flow.errorMessage != null) {
            item(key = "error") {
                Banner(
                    title = "Could not save your choice",
                    message = flow.errorMessage,
                    symbol = FuelstrideSymbols.Warning,
                    role = Role.ErrorContainer
                )
            }
        }
        item(key = "summary") {
            Card(tonalLevel = SurfaceLevel.Low) {
                Text(
                    text = "Proposal summary",
                    role = TextRole.LabelLarge,
                    colorRole = Role.Primary
                )
                Text(
                    text = flow.proposal.summary,
                    modifier = Modifier.padding(top = 4.dp),
                    role = TextRole.TitleMedium,
                    colorRole = Role.OnSurface
                )
                if (plan != null) {
                    val start = parseLocalDate(plan.startDate)?.let(::formatDateLabel) ?: plan.startDate
                    Text(
                        text = "${plan.weeks.size} weeks · starts $start",
                        modifier = Modifier.padding(top = 4.dp),
                        role = TextRole.BodySmall,
                        colorRole = Role.OnSurfaceVariant,
                        tabularNumbers = true
                    )
                    Text(
                        text = "Generated by ${plan.generatedBy.model} on " +
                            formatDateTime(plan.generatedBy.at, zone),
                        modifier = Modifier.padding(top = 2.dp),
                        role = TextRole.BodySmall,
                        colorRole = Role.OnSurfaceVariant,
                        tabularNumbers = true
                    )
                }
            }
        }
        if (plan != null) {
            item(key = "rationale") {
                Card(tonalLevel = SurfaceLevel.Low) {
                    Text(text = "Why this plan", role = TextRole.TitleMedium, colorRole = Role.OnSurface)
                    Text(
                        text = plan.rationale,
                        modifier = Modifier.padding(top = 6.dp),
                        role = TextRole.BodyMedium,
                        colorRole = Role.OnSurface
                    )
                }
            }
            items(items = plan.weeks, key = { week -> week.index }) { week ->
                WeekReviewCard(week)
            }
        } else {
            item(key = "no-details") {
                Card(tonalLevel = SurfaceLevel.Low) {
                    Text(
                        text = "The plan details could not be shown. You can reject this proposal " +
                            "and try again.",
                        role = TextRole.BodyMedium,
                        colorRole = Role.OnSurfaceVariant
                    )
                }
            }
        }
        item(key = "actions") {
            Column(verticalArrangement = Arrangement.spacedBy(8.dp)) {
                Row(horizontalArrangement = Arrangement.spacedBy(8.dp)) {
                    Button(
                        text = "Accept plan",
                        onClick = actions.onAccept,
                        modifier = Modifier.weight(1f),
                        symbol = FuelstrideSymbols.CheckCircle,
                        enabled = !flow.isSubmitting
                    )
                    Button(
                        text = "Reject",
                        onClick = actions.onReject,
                        modifier = Modifier.weight(1f),
                        style = ButtonStyle.Outlined,
                        symbol = FuelstrideSymbols.Cancel,
                        enabled = !flow.isSubmitting
                    )
                }
                if (flow.isSubmitting) {
                    Row(
                        modifier = Modifier.fillMaxWidth(),
                        horizontalArrangement = Arrangement.Center,
                        verticalAlignment = Alignment.CenterVertically
                    ) {
                        CircularProgressIndicator(
                            modifier = Modifier.size(16.dp),
                            strokeWidth = 2.dp
                        )
                        Text(
                            text = "Saving…",
                            modifier = Modifier.padding(start = 8.dp),
                            role = TextRole.BodySmall,
                            colorRole = Role.OnSurfaceVariant
                        )
                    }
                }
            }
        }
    }
}

@Composable
private fun WeekReviewCard(week: PlanWeek) {
    val days = week.days.sortedBy { it.date }
    Card(tonalLevel = SurfaceLevel.Low) {
        Row(
            modifier = Modifier.fillMaxWidth(),
            verticalAlignment = Alignment.CenterVertically
        ) {
            Text(
                text = "Week ${week.index} · ${week.focus}",
                modifier = Modifier.weight(1f),
                role = TextRole.TitleMedium,
                colorRole = Role.OnSurface
            )
            Text(
                text = "Load ${formatLoad(week.plannedLoad)}",
                role = TextRole.LabelLarge,
                colorRole = Role.OnSurfaceVariant,
                tabularNumbers = true
            )
        }
        if (days.isEmpty()) {
            Text(
                text = "No sessions this week.",
                modifier = Modifier.padding(top = 8.dp),
                role = TextRole.BodySmall,
                colorRole = Role.OnSurfaceVariant
            )
        } else {
            days.forEachIndexed { index, day ->
                if (index > 0) {
                    Divider(modifier = Modifier.padding(vertical = 8.dp))
                }
                ReviewDayRow(day, modifier = Modifier.padding(top = if (index == 0) 10.dp else 0.dp))
            }
        }
    }
}

@Composable
private fun ReviewDayRow(workout: PlannedWorkout, modifier: Modifier = Modifier) {
    Column(modifier = modifier) {
        Row(
            modifier = Modifier.fillMaxWidth(),
            horizontalArrangement = Arrangement.SpaceBetween,
            verticalAlignment = Alignment.CenterVertically
        ) {
            val date = parseLocalDate(workout.date)?.let(::formatDateLabel) ?: workout.date
            Text(
                text = date,
                role = TextRole.LabelLarge,
                colorRole = Role.Primary,
                tabularNumbers = true
            )
            Text(
                text = statusLabel(workout.status),
                role = TextRole.LabelSmall,
                colorRole = Role.OnSurfaceVariant
            )
        }
        Text(
            text = workout.title,
            modifier = Modifier.padding(top = 2.dp),
            role = TextRole.TitleSmall,
            colorRole = Role.OnSurface
        )
        Text(
            text = "${sportLabel(workout.sport)} · " +
                "${formatDuration(workout.durationMin * 60)} · ${intensityLabel(workout.intensity)}",
            modifier = Modifier.padding(top = 2.dp),
            role = TextRole.BodySmall,
            colorRole = Role.OnSurfaceVariant,
            tabularNumbers = true
        )
        if (workout.purpose.isNotBlank()) {
            Text(
                text = workout.purpose,
                modifier = Modifier.padding(top = 2.dp),
                role = TextRole.BodySmall,
                colorRole = Role.OnSurfaceVariant
            )
        }
    }
}

@Composable
private fun FailedScreen(flow: PlanFlowUi.Failed, actions: PlanFlowActions) {
    val chrome = chromeInsets()
    LazyColumn(
        modifier = Modifier.fillMaxSize(),
        contentPadding = PaddingValues(
            start = 16.dp,
            top = chrome.top + 8.dp,
            end = 16.dp,
            bottom = chrome.bottom + 32.dp
        ),
        verticalArrangement = Arrangement.spacedBy(12.dp)
    ) {
        item(key = "bar") { DetailTopBar(title = "Generate plan", onBack = actions.onBack) }
        item(key = "error") {
            ErrorState(
                title = if (flow.offline) "You're offline" else "Could not generate your plan",
                message = flow.message,
                retryLabel = "Try again",
                onRetry = actions.onRetry
            )
        }
        item(key = "close") {
            Button(
                text = "Close",
                onClick = actions.onBack,
                modifier = Modifier.fillMaxWidth(),
                style = ButtonStyle.Text
            )
        }
    }
}
