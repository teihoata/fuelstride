package nz.fuelstride.app.feature.train

import androidx.compose.foundation.layout.fillMaxWidth
import androidx.compose.foundation.layout.padding
import androidx.compose.foundation.layout.size
import androidx.compose.material3.CircularProgressIndicator
import androidx.compose.runtime.Composable
import androidx.compose.ui.Modifier
import androidx.compose.ui.semantics.contentDescription
import androidx.compose.ui.semantics.heading
import androidx.compose.ui.semantics.semantics
import androidx.compose.ui.unit.dp
import java.time.DayOfWeek
import java.time.ZoneId
import nz.fuelstride.core.formatDuration
import nz.fuelstride.core.formatDurationSpoken
import nz.fuelstride.core.model.Goal
import nz.fuelstride.core.model.TrainingPlan
import nz.fuelstride.design.Button
import nz.fuelstride.design.ButtonStyle
import nz.fuelstride.design.Card
import nz.fuelstride.design.Divider
import nz.fuelstride.design.FuelstrideSymbols
import nz.fuelstride.design.Role
import nz.fuelstride.design.Statement
import nz.fuelstride.design.Text
import nz.fuelstride.design.TextRole

/** Plan generation: goal, progress, review and failure, each opening with a statement on the field. */
@Composable
internal fun PlanFlowScreen(
    flow: PlanFlowUi,
    zone: ZoneId,
    actions: PlanFlowActions,
    modifier: Modifier = Modifier,
    currentPlan: TrainingPlan? = null
) {
    when (flow) {
        PlanFlowUi.Idle -> Unit
        PlanFlowUi.NoGoal -> NoGoalScreen(actions, modifier)
        is PlanFlowUi.GoalSummary -> GoalSummaryScreen(flow, actions, modifier)
        is PlanFlowUi.Progress -> ProgressScreen(flow, actions, modifier)
        is PlanFlowUi.Review -> ReviewScreen(flow, currentPlan, zone, actions, modifier)
        is PlanFlowUi.Failed -> FailedScreen(flow, actions, modifier)
    }
}

@Composable
private fun FlowScreen(
    eyebrow: String,
    statement: String,
    onBack: () -> Unit,
    modifier: Modifier,
    content: @Composable () -> Unit
) {
    FieldScreen(
        modifier = modifier,
        hero = {
            FieldHero(eyebrow = eyebrow, onBack = onBack) {
                Statement(
                    text = statement,
                    modifier = Modifier
                        .padding(top = 8.dp)
                        .semantics { heading() },
                    colorRole = Role.OnField
                )
            }
        },
        content = content
    )
}

@Composable
private fun NoGoalScreen(actions: PlanFlowActions, modifier: Modifier) {
    FlowScreen("Generate plan", "No active goal.", actions.onBack, modifier) {
        Text(text = "Add a goal in onboarding before generating a training plan.", role = TextRole.TitleMedium)
        Button(text = "Go back", onClick = actions.onBack, modifier = Modifier.fillMaxWidth())
    }
}

@Composable
private fun GoalSummaryScreen(flow: PlanFlowUi.GoalSummary, actions: PlanFlowActions, modifier: Modifier) {
    val eyebrow = if (flow.hasActivePlan) "Regenerate plan" else "Generate plan"
    FlowScreen(eyebrow, "Your goal. Your plan.", actions.onBack, modifier) {
        GoalCard(flow.goal)
        Text(
            text = "Your current plan stays active. Nothing changes until you accept the new plan. " +
                "We use your goal and recent training to build it.",
            colorRole = Role.OnSurfaceVariant
        )
        Button(
            text = "Generate plan",
            onClick = actions.onConfirm,
            modifier = Modifier.fillMaxWidth(),
            symbol = FuelstrideSymbols.Refresh
        )
        Button(text = "Cancel", onClick = actions.onBack, modifier = Modifier.fillMaxWidth(), style = ButtonStyle.Text)
    }
}

@Suppress("LongMethod")
@Composable
private fun GoalCard(goal: Goal) {
    Card {
        Text(
            text = "Your goal",
            role = TextRole.Eyebrow,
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
                modifier = Modifier
                    .padding(top = 2.dp)
                    .semantics { contentDescription = availabilityMinutesSpoken(goal) },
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
private fun availabilityMinutes(goal: Goal, spoken: Boolean = false): String {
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
            val seconds = minutes * SECONDS_PER_MINUTE
            val duration = if (spoken) formatDurationSpoken(seconds) else formatDuration(seconds)
            "${dayNames[day]} $duration"
        }
    }.joinToString(" · ")
}

private fun availabilityMinutesSpoken(goal: Goal): String = availabilityMinutes(goal, spoken = true)

private const val SECONDS_PER_MINUTE: Double = 60.0

@Composable
private fun ProgressScreen(flow: PlanFlowUi.Progress, actions: PlanFlowActions, modifier: Modifier) {
    FlowScreen("Generate plan", "Building your plan.", actions.onBack, modifier) {
        CircularProgressIndicator(modifier = Modifier.size(56.dp), strokeWidth = 6.dp)
        Text(text = flow.message, role = TextRole.TitleMedium)
        Text(
            text = "This can take a minute. Your current plan stays unchanged until you accept.",
            colorRole = Role.OnSurfaceVariant
        )
        Button(
            text = "Cancel",
            onClick = actions.onBack,
            modifier = Modifier.fillMaxWidth(),
            style = ButtonStyle.Outlined
        )
    }
}

@Composable
private fun ReviewScreen(
    flow: PlanFlowUi.Review,
    currentPlan: TrainingPlan?,
    zone: ZoneId,
    actions: PlanFlowActions,
    modifier: Modifier
) {
    FlowScreen("Review proposal", "Check it over.", actions.onBack, modifier) {
        ProposalReview(flow = flow, currentPlan = currentPlan, zone = zone, actions = actions)
    }
}

@Composable
private fun FailedScreen(flow: PlanFlowUi.Failed, actions: PlanFlowActions, modifier: Modifier) {
    val statement = if (flow.offline) "You're offline." else "Could not generate your plan."
    FlowScreen("Generate plan", statement, actions.onBack, modifier) {
        Text(text = flow.message, role = TextRole.TitleMedium)
        if (flow.aiUnavailable) {
            Button(
                text = "Connect an AI",
                onClick = actions.onConnectAi,
                modifier = Modifier.fillMaxWidth(),
                symbol = FuelstrideSymbols.SmartToy
            )
            Button(
                text = "Try again",
                onClick = actions.onRetry,
                modifier = Modifier.fillMaxWidth(),
                style = ButtonStyle.Text
            )
        } else {
            Button(text = "Try again", onClick = actions.onRetry, modifier = Modifier.fillMaxWidth())
        }
        Button(text = "Close", onClick = actions.onBack, modifier = Modifier.fillMaxWidth(), style = ButtonStyle.Text)
    }
}
