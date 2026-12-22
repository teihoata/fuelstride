@file:Suppress(
    "MatchingDeclarationName",
    "CyclomaticComplexMethod",
    "LongMethod",
    "LongParameterList",
    "TooManyFunctions"
)

package nz.fuelstride.app.feature.settings

import androidx.compose.foundation.layout.fillMaxWidth
import androidx.compose.runtime.Composable
import androidx.compose.ui.Modifier
import nz.fuelstride.core.model.SourceId
import nz.fuelstride.design.Banner
import nz.fuelstride.design.Button
import nz.fuelstride.design.ButtonStyle
import nz.fuelstride.design.Card
import nz.fuelstride.design.Divider
import nz.fuelstride.design.ErrorState
import nz.fuelstride.design.FuelstrideSymbols
import nz.fuelstride.design.ListGroup
import nz.fuelstride.design.ListRow
import nz.fuelstride.design.Role
import nz.fuelstride.design.SurfaceLevel
import nz.fuelstride.design.Switch
import nz.fuelstride.design.Text
import nz.fuelstride.design.TextRole

internal data class PrivacyActions(
    val onBack: () -> Unit = {},
    val onRetry: () -> Unit = {},
    val onRetryOptions: () -> Unit = {},
    val onToggleAiProcessing: (Boolean) -> Unit = {},
    val onToggleSource: (SourceId, Boolean) -> Unit = { _, _ -> },
    val onSaveConsent: () -> Unit = {},
    val onExport: () -> Unit = {},
    val onRequestDelete: () -> Unit = {},
    val onDismissDelete: () -> Unit = {},
    val onConfirmDelete: () -> Unit = {}
)

@Composable
internal fun PrivacyScreen(state: PrivacyUiState, actions: PrivacyActions = PrivacyActions()) {
    SettingsSurface {
        SettingsColumn {
            SettingsHeader(title = "Privacy and data", onBack = actions.onBack)
            when (state) {
                PrivacyUiState.Loading -> SettingsLoadingRows(rows = 4)

                PrivacyUiState.Offline -> ErrorState(
                    title = "You're offline",
                    message = "Connect to the internet to see and change your privacy settings.",
                    onRetry = actions.onRetry
                )

                is PrivacyUiState.Error -> ErrorState(
                    title = "Couldn't load your privacy settings",
                    message = state.message,
                    onRetry = actions.onRetry
                )

                is PrivacyUiState.Content -> PrivacyContentColumn(state.content, actions)
            }
        }
        val content = (state as? PrivacyUiState.Content)?.content
        SettingsConfirmSheet(
            visible = content?.showDeleteConfirm == true,
            title = "Delete my data",
            message = "This erases your account and all your data, including workouts, plans, " +
                "connections and tokens. It can't be undone.",
            confirmLabel = "Delete my data",
            busy = content?.deleting == true,
            onDismiss = actions.onDismissDelete,
            onConfirm = actions.onConfirmDelete
        )
    }
}

@Composable
private fun PrivacyContentColumn(content: PrivacyContent, actions: PrivacyActions) {
    if (content.isStale) {
        Banner(
            title = "Showing saved privacy settings",
            message = "This updates when you're back online.",
            symbol = FuelstrideSymbols.CloudOff,
            role = Role.SurfaceContainerHigh
        )
    }
    SettingsNotice(content.notice, content.noticeIsError)
    Card(tonalLevel = SurfaceLevel.Low) {
        Switch(
            checked = content.aiProcessing,
            onCheckedChange = actions.onToggleAiProcessing,
            label = "Use AI features",
            supportingText = "Send summaries from the sources you choose to Anthropic's Claude " +
                "API or Google's Gemini API for plans and the coach. With your own key, data goes " +
                "to that provider under your account and its terms; a free Gemini key may let " +
                "Google use prompts to improve its products.",
            enabled = !content.saving && !content.deleting
        )
        SettingsNote("Your email and exact birth date are never sent. Strava data is never used by AI.")
    }
    SettingsSectionTitle("Sources to include")
    if (content.optionsError != null) {
        Banner(
            title = "Couldn't load connected providers",
            message = content.optionsError,
            symbol = FuelstrideSymbols.Warning,
            role = Role.PrimaryContainer,
            actionLabel = "Try again",
            onAction = actions.onRetryOptions
        )
    }
    Card(tonalLevel = SurfaceLevel.Low) {
        content.options.forEach { option ->
            Switch(
                checked = option.source in content.selected,
                onCheckedChange = { checked -> actions.onToggleSource(option.source, checked) },
                label = option.label,
                supportingText = option.description,
                enabled = !content.saving && !content.deleting
            )
        }
    }
    if (content.aiProcessing && content.selected.isEmpty() && !content.saving) {
        Text(
            text = "Choose at least one source, or turn AI features off.",
            role = TextRole.BodySmall,
            colorRole = Role.Error
        )
    }
    if (!content.aiProcessing) {
        SettingsNote("AI features are off. Plans and the coach won't use your data.")
    }
    Button(
        text = if (content.saving) "Saving…" else "Save consent",
        onClick = actions.onSaveConsent,
        modifier = Modifier.fillMaxWidth(),
        enabled = !content.saving && !content.deleting
    )
    SettingsSectionTitle("Your data")
    ListGroup(tonalLevel = SurfaceLevel.Low) {
        ListRow(
            headline = "Export my data",
            supportingText = "Save a JSON copy of everything in your account.",
            leadingSymbol = FuelstrideSymbols.Share,
            trailingSymbol = if (content.exporting) null else FuelstrideSymbols.ChevronRight,
            trailingDescription = if (content.exporting) null else "Export my data",
            trailingText = if (content.exporting) "Exporting…" else null,
            onClick = actions.onExport,
            enabled = !content.exporting && !content.deleting
        )
        Divider()
        ListRow(
            headline = "Delete my data",
            supportingText = "Erase your account, connections and health data. This can't be undone.",
            leadingSymbol = FuelstrideSymbols.Delete,
            trailingSymbol = FuelstrideSymbols.ChevronRight,
            trailingDescription = "Delete my data",
            onClick = actions.onRequestDelete,
            enabled = !content.deleting && !content.saving
        )
    }
    if (content.deleting) {
        Text(
            text = "Deleting your data…",
            role = TextRole.BodyMedium,
            colorRole = Role.OnSurfaceVariant
        )
    }
}
