@file:Suppress("MatchingDeclarationName")

package nz.fuelstride.app.feature.goal

import androidx.compose.foundation.layout.fillMaxWidth
import androidx.compose.runtime.Composable
import androidx.compose.ui.Modifier
import java.text.DecimalFormat
import nz.fuelstride.app.feature.onboarding.GoalFormActions
import nz.fuelstride.app.feature.onboarding.GoalFormFields
import nz.fuelstride.app.feature.settings.SettingsColumn
import nz.fuelstride.app.feature.settings.SettingsHeader
import nz.fuelstride.app.feature.settings.SettingsLoadingRows
import nz.fuelstride.app.feature.settings.SettingsNote
import nz.fuelstride.app.feature.settings.SettingsSurface
import nz.fuelstride.design.Button
import nz.fuelstride.design.ButtonStyle
import nz.fuelstride.design.ErrorState
import nz.fuelstride.design.Statement
import nz.fuelstride.design.Switch
import nz.fuelstride.design.Text

internal data class GoalEditorActions(
    val onBack: () -> Unit = {},
    val onRetry: () -> Unit = {},
    val form: GoalFormActions = GoalFormActions(),
    val onKeepTargetChange: (Boolean) -> Unit = {},
    val onSave: () -> Unit = {},
    val onNewPlan: () -> Unit = {}
)

/** Changes or adds the goal, then offers a new plan: saving never rewrites one. */
@Composable
internal fun GoalEditorScreen(state: GoalEditorUiState, actions: GoalEditorActions = GoalEditorActions()) {
    val form = state as? GoalEditorUiState.Form
    val saveError = form?.form?.errorMessage?.let { "Couldn't save your goal. $it" }
    val blocked = when (form?.blocked) {
        GoalBlocked.OFFLINE -> "You're offline. This is your saved goal; it can't be changed now."
        GoalBlocked.NOT_REFRESHED -> "Couldn't refresh. This is your saved goal; it can't be changed now."
        null -> null
    }
    SettingsSurface(notice = saveError ?: blocked, noticeIsError = saveError != null) {
        SettingsColumn {
            SettingsHeader(title = if (form?.isAdding == true) "Add a goal" else "Your goal", onBack = actions.onBack)
            when (state) {
                GoalEditorUiState.Loading -> SettingsLoadingRows(rows = 5)

                is GoalEditorUiState.Failed -> ErrorState(
                    title = if (state.offline) "You're offline" else "Couldn't load your goal",
                    message = if (state.offline) {
                        "Connect to the internet to see and change your goal."
                    } else {
                        state.message ?: "Try again."
                    },
                    onRetry = actions.onRetry
                )

                is GoalEditorUiState.Form -> GoalEditorForm(state, actions)

                GoalEditorUiState.Saved -> {
                    Statement(text = "Goal saved.")
                    Text(text = "Energy targets and the coach use it now. Saving doesn't change your training plan.")
                    Button(
                        text = "Generate a new plan",
                        onClick = actions.onNewPlan,
                        modifier = Modifier.fillMaxWidth()
                    )
                    Button(
                        text = "Done",
                        onClick = actions.onBack,
                        modifier = Modifier.fillMaxWidth(),
                        style = ButtonStyle.Outlined
                    )
                }
            }
        }
    }
}

@Composable
private fun GoalEditorForm(state: GoalEditorUiState.Form, actions: GoalEditorActions) {
    val enabled = state.canSave && !state.form.isLoading
    GoalFormFields(state = state.form, actions = actions.form, enabled = enabled)
    state.note?.let { SettingsNote(it) }
    state.targetWeightKg?.let { weight ->
        Switch(
            checked = state.keepsTargetValue,
            onCheckedChange = actions.onKeepTargetChange,
            label = "Keep target weight of ${DecimalFormat("0.#").format(weight)} kg",
            supportingText = "Your energy targets move towards it at a safe pace.",
            enabled = enabled
        )
    }
    Button(
        text = when {
            state.form.isLoading -> "Saving…"
            state.isAdding -> "Add goal"
            else -> "Save goal"
        },
        onClick = actions.onSave,
        modifier = Modifier.fillMaxWidth(),
        enabled = enabled
    )
}
