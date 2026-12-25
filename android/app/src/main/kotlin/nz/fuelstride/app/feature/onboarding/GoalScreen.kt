@file:Suppress("LongParameterList", "LongMethod")

package nz.fuelstride.app.feature.onboarding

import androidx.compose.foundation.layout.Arrangement
import androidx.compose.foundation.layout.FlowRow
import androidx.compose.foundation.layout.Spacer
import androidx.compose.foundation.layout.fillMaxWidth
import androidx.compose.foundation.layout.height
import androidx.compose.runtime.Composable
import androidx.compose.ui.Modifier
import androidx.compose.ui.unit.dp
import nz.fuelstride.design.Button
import nz.fuelstride.design.Chip
import nz.fuelstride.design.DatePicker
import nz.fuelstride.design.Picker
import nz.fuelstride.design.Role
import nz.fuelstride.design.Text
import nz.fuelstride.design.TextField
import nz.fuelstride.design.TextRole

/** Goal: kind, title, sport, target date, days per week and minutes per day. */
@Composable
fun GoalScreen(
    state: GoalUiState,
    onKindChange: (Int) -> Unit,
    onTitleChange: (String) -> Unit,
    onSportChange: (Int) -> Unit,
    onTargetDateSelected: (Long?) -> Unit,
    onDayToggled: (Int) -> Unit,
    onMinutesChange: (String) -> Unit,
    onSubmit: () -> Unit,
    onBack: () -> Unit
) {
    OnboardingStepLayout(
        step = OnboardingStep.GOAL,
        title = "Your goal",
        question = "What are you training for?",
        errorTitle = "Couldn't save your goal",
        error = state.errorMessage,
        subtitle = "What are you working towards? You can change this later.",
        onBack = onBack
    ) {
        GoalFormFields(
            state = state,
            actions = GoalFormActions(
                onKindChange = onKindChange,
                onTitleChange = onTitleChange,
                onSportChange = onSportChange,
                onTargetDateSelected = onTargetDateSelected,
                onDayToggled = onDayToggled,
                onMinutesChange = onMinutesChange
            ),
            enabled = !state.isLoading
        )
        Spacer(modifier = Modifier.height(24.dp))
        Button(
            text = if (state.isLoading) "Saving…" else "Continue",
            onClick = onSubmit,
            modifier = Modifier.fillMaxWidth(),
            enabled = !state.isLoading
        )
    }
}

internal data class GoalFormActions(
    val onKindChange: (Int) -> Unit = {},
    val onTitleChange: (String) -> Unit = {},
    val onSportChange: (Int) -> Unit = {},
    val onTargetDateSelected: (Long?) -> Unit = {},
    val onDayToggled: (Int) -> Unit = {},
    val onMinutesChange: (String) -> Unit = {}
)

/** The goal's fields, the same in onboarding and afterwards. */
@Composable
internal fun GoalFormFields(state: GoalUiState, actions: GoalFormActions, enabled: Boolean) {
    with(actions) {
        Picker(
            options = GoalKindLabels,
            selectedIndex = state.kindIndex,
            onSelect = onKindChange,
            label = "Goal type",
            enabled = enabled
        )
        Spacer(modifier = Modifier.height(12.dp))
        TextField(
            value = state.title,
            onValueChange = onTitleChange,
            label = "Title",
            placeholder = "e.g. Auckland Half Marathon",
            errorMessage = state.titleError,
            enabled = enabled
        )
        Spacer(modifier = Modifier.height(12.dp))
        Picker(
            options = GoalSportLabels,
            selectedIndex = state.sportIndex.coerceIn(GoalSportLabels.indices),
            onSelect = onSportChange,
            label = "Sport (optional)",
            enabled = enabled
        )
        Spacer(modifier = Modifier.height(12.dp))
        DatePicker(
            selectedDateMillis = state.targetDateMillis,
            onDateSelected = onTargetDateSelected,
            label = "Target date (optional)",
            enabled = enabled
        )
        FieldError(state.targetDateError)
        Spacer(modifier = Modifier.height(16.dp))
        Text(text = "Days per week", role = TextRole.LabelLarge, colorRole = Role.OnSurface)
        Spacer(modifier = Modifier.height(4.dp))
        FlowRow(
            modifier = Modifier.fillMaxWidth(),
            horizontalArrangement = Arrangement.spacedBy(8.dp),
            verticalArrangement = Arrangement.spacedBy(8.dp)
        ) {
            WeekdayLabels.forEachIndexed { index, day ->
                Chip(
                    label = day,
                    onClick = { onDayToggled(index) },
                    selected = index in state.selectedDays,
                    enabled = enabled
                )
            }
        }
        FieldError(state.daysError)
        Spacer(modifier = Modifier.height(12.dp))
        TextField(
            value = state.minutesPerDay,
            onValueChange = onMinutesChange,
            label = "Minutes per active day",
            placeholder = "45",
            supportingText = "We'll shape sessions around this many minutes on the days you pick.",
            errorMessage = state.minutesError,
            enabled = enabled
        )
    }
}
