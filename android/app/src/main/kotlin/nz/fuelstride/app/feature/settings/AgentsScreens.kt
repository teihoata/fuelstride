@file:Suppress("MatchingDeclarationName", "LongMethod", "LongParameterList", "TooManyFunctions")

package nz.fuelstride.app.feature.settings

import androidx.compose.foundation.layout.Arrangement
import androidx.compose.foundation.layout.Column
import androidx.compose.foundation.layout.fillMaxWidth
import androidx.compose.foundation.rememberScrollState
import androidx.compose.foundation.verticalScroll
import androidx.compose.runtime.Composable
import androidx.compose.ui.Modifier
import androidx.compose.ui.unit.dp
import nz.fuelstride.core.model.AccessTokenScope
import nz.fuelstride.design.Banner
import nz.fuelstride.design.Button
import nz.fuelstride.design.ButtonStyle
import nz.fuelstride.design.Card
import nz.fuelstride.design.ErrorState
import nz.fuelstride.design.FuelstrideSymbols
import nz.fuelstride.design.Role
import nz.fuelstride.design.Sheet
import nz.fuelstride.design.SurfaceLevel
import nz.fuelstride.design.Switch
import nz.fuelstride.design.Text
import nz.fuelstride.design.TextField
import nz.fuelstride.design.TextRole

internal data class AgentsActions(
    val onBack: () -> Unit = {},
    val onRetry: () -> Unit = {},
    val onOpenCreate: () -> Unit = {},
    val onDismissCreate: () -> Unit = {},
    val onFormNameChange: (String) -> Unit = {},
    val onToggleScope: (AccessTokenScope, Boolean) -> Unit = { _, _ -> },
    val onSubmitCreate: () -> Unit = {},
    val onDismissSecret: () -> Unit = {},
    val onRequestRevoke: (TokenItemUi) -> Unit = {},
    val onDismissRevoke: () -> Unit = {},
    val onConfirmRevoke: () -> Unit = {},
    val onCopy: (String, String) -> Unit = { _, _ -> }
)

@Composable
internal fun AgentsScreen(state: AgentsUiState, actions: AgentsActions = AgentsActions()) {
    SettingsSurface {
        val data = when (state) {
            is AgentsUiState.Empty -> state.data
            is AgentsUiState.Content -> state.data
            else -> null
        }
        SettingsColumn {
            SettingsHeader(title = "Agents", onBack = actions.onBack)
            when (state) {
                AgentsUiState.Loading -> SettingsLoadingRows(rows = 4)

                AgentsUiState.Offline -> ErrorState(
                    title = "You're offline",
                    message = "Connect to the internet to manage your tokens.",
                    onRetry = actions.onRetry
                )

                is AgentsUiState.Error -> ErrorState(
                    title = "Couldn't load your tokens",
                    message = state.message,
                    onRetry = actions.onRetry
                )

                is AgentsUiState.Empty -> AgentsContentColumn(state.data, actions)

                is AgentsUiState.Content -> AgentsContentColumn(state.data, actions)
            }
        }
        if (data != null) {
            AgentsCreateSheet(data, actions)
            SettingsConfirmSheet(
                visible = data.pendingRevoke != null,
                title = "Revoke ${data.pendingRevoke?.name.orEmpty()}?",
                message = "Agents using this token will stop working straight away.",
                confirmLabel = "Revoke",
                busy = data.revokingId != null,
                onDismiss = actions.onDismissRevoke,
                onConfirm = actions.onConfirmRevoke
            )
        }
    }
}

@Composable
private fun AgentsContentColumn(data: AgentsData, actions: AgentsActions) {
    Card(tonalLevel = SurfaceLevel.Low) {
        Text(text = "Connect an agent", role = TextRole.TitleMedium, colorRole = Role.OnSurface)
        SettingsNote(
            "Add Fuelstride as a Streamable HTTP MCP server in your AI agent. Use a personal access token below."
        )
        Text(text = "MCP endpoint", role = TextRole.LabelMedium, colorRole = Role.OnSurfaceVariant)
        Text(
            text = data.mcpEndpoint,
            role = TextRole.BodyMedium,
            colorRole = Role.OnSurface,
            tabularNumbers = true
        )
        Button(
            text = "Copy endpoint",
            onClick = { actions.onCopy("MCP endpoint", data.mcpEndpoint) },
            modifier = Modifier.fillMaxWidth(),
            style = ButtonStyle.Outlined,
            symbol = FuelstrideSymbols.ContentCopy
        )
        SettingsNote(
            "Agents can read only the scopes you grant. Strava and Garmin data is never shared with agents."
        )
    }
    SettingsNotice(data.notice, data.noticeIsError)
    data.created?.let { created -> CreatedTokenCard(created, actions) }
    SettingsSectionTitle("Personal access tokens")
    if (data.tokens.isEmpty()) {
        Card(tonalLevel = SurfaceLevel.Low) {
            Text(
                text = "No personal access tokens yet.",
                role = TextRole.TitleSmall,
                colorRole = Role.OnSurface
            )
            SettingsNote("Create one to let an agent read your Fuelstride data over MCP.")
        }
    } else {
        data.tokens.forEach { token -> TokenCard(token, data.revokingId, actions.onRequestRevoke) }
    }
    Button(
        text = "Create token",
        onClick = actions.onOpenCreate,
        modifier = Modifier.fillMaxWidth(),
        symbol = FuelstrideSymbols.Add,
        enabled = data.revokingId == null && !data.creating
    )
}

@Composable
private fun CreatedTokenCard(created: CreatedTokenUi, actions: AgentsActions) {
    Card(tonalLevel = SurfaceLevel.High) {
        Text(text = "Copy your new token now", role = TextRole.TitleMedium, colorRole = Role.OnSurface)
        SettingsNote("This secret is shown once. You won't see it again.")
        Text(
            text = created.secret,
            role = TextRole.BodyLarge,
            colorRole = Role.OnSurface,
            tabularNumbers = true
        )
        Button(
            text = "Copy token",
            onClick = { actions.onCopy("Fuelstride token", created.secret) },
            modifier = Modifier.fillMaxWidth(),
            symbol = FuelstrideSymbols.ContentCopy
        )
        Button(
            text = "Done",
            onClick = actions.onDismissSecret,
            modifier = Modifier.fillMaxWidth(),
            style = ButtonStyle.Outlined
        )
    }
}

@Composable
private fun TokenCard(token: TokenItemUi, revokingId: String?, onRequestRevoke: (TokenItemUi) -> Unit) {
    Card(tonalLevel = SurfaceLevel.Low) {
        Text(text = token.name, role = TextRole.TitleMedium, colorRole = Role.OnSurface)
        Text(
            text = token.scopeLabels.joinToString(" · "),
            role = TextRole.BodySmall,
            colorRole = Role.OnSurfaceVariant
        )
        Text(
            text = "${token.createdLabel} · ${token.lastUsedLabel}",
            role = TextRole.BodySmall,
            colorRole = Role.OnSurfaceVariant
        )
        Button(
            text = if (revokingId == token.id) "Revoking…" else "Revoke",
            onClick = { onRequestRevoke(token) },
            modifier = Modifier.fillMaxWidth(),
            style = ButtonStyle.Outlined,
            enabled = revokingId == null,
            role = Role.Error
        )
    }
}

@Composable
private fun AgentsCreateSheet(data: AgentsData, actions: AgentsActions) {
    Sheet(
        visible = data.formOpen,
        onDismissRequest = actions.onDismissCreate,
        title = "Create token"
    ) {
        Column(
            modifier = Modifier.verticalScroll(rememberScrollState()),
            verticalArrangement = Arrangement.spacedBy(8.dp)
        ) {
            TextField(
                value = data.form.name,
                onValueChange = actions.onFormNameChange,
                label = "Token name",
                placeholder = "e.g. Training agent",
                supportingText = "A name to recognise this token later.",
                errorMessage = data.form.nameError,
                enabled = !data.creating
            )
            Text(text = "Scopes", role = TextRole.LabelLarge, colorRole = Role.OnSurface)
            SettingsNote("Choose what this token can read.")
            AccessTokenScopeOptions.forEach { option ->
                Switch(
                    checked = option.scope in data.form.selectedScopes,
                    onCheckedChange = { checked -> actions.onToggleScope(option.scope, checked) },
                    label = scopeTitle(option.scope),
                    supportingText = option.description,
                    enabled = !data.creating
                )
            }
            if (data.form.scopeError != null) {
                Text(
                    text = data.form.scopeError,
                    role = TextRole.BodySmall,
                    colorRole = Role.Error
                )
            }
            if (data.notice != null && data.noticeIsError) {
                Banner(
                    title = "Couldn't create the token",
                    message = data.notice,
                    symbol = FuelstrideSymbols.Warning,
                    role = Role.ErrorContainer
                )
            }
            Button(
                text = if (data.creating) "Creating…" else "Create token",
                onClick = actions.onSubmitCreate,
                modifier = Modifier.fillMaxWidth(),
                enabled = !data.creating
            )
            Button(
                text = "Cancel",
                onClick = actions.onDismissCreate,
                modifier = Modifier.fillMaxWidth(),
                style = ButtonStyle.Outlined,
                enabled = !data.creating
            )
        }
    }
}
