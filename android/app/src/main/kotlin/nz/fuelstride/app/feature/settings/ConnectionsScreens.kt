@file:Suppress("MatchingDeclarationName", "LongMethod", "LongParameterList", "TooManyFunctions")

package nz.fuelstride.app.feature.settings

import androidx.compose.foundation.layout.Arrangement
import androidx.compose.foundation.layout.Row
import androidx.compose.foundation.layout.fillMaxWidth
import androidx.compose.runtime.Composable
import androidx.compose.ui.Alignment
import androidx.compose.ui.Modifier
import nz.fuelstride.core.model.SourceId
import nz.fuelstride.design.ActivityLine
import nz.fuelstride.design.Button
import nz.fuelstride.design.ButtonStyle
import nz.fuelstride.design.ErrorState
import nz.fuelstride.design.FuelstrideSymbols
import nz.fuelstride.design.Role
import nz.fuelstride.design.Text
import nz.fuelstride.design.TextRole

internal data class ConnectionsActions(
    val onBack: () -> Unit = {},
    val onRetry: () -> Unit = {},
    val onSyncNow: () -> Unit = {},
    val onConnect: (SourceId) -> Unit = {},
    val onRequestDisconnect: (SourceId) -> Unit = {},
    val onDismissDisconnect: () -> Unit = {},
    val onConfirmDisconnect: () -> Unit = {},
    val onPickFile: () -> Unit = {}
)

@Composable
internal fun ConnectionsScreen(state: ConnectionsUiState, actions: ConnectionsActions = ConnectionsActions()) {
    val shown = (state as? ConnectionsUiState.Content)?.content
    val importError = (shown?.importState as? FileImportState.Error)?.let {
        "Couldn't import that file. ${it.message}"
    }
    SettingsSurface(
        notice = joinNotices(
            importError,
            shown?.notice,
            shown?.takeIf { it.isStale }?.let {
                "Showing saved connections. This updates when you're back online."
            }
        ),
        noticeIsError = importError != null || shown?.noticeIsError == true
    ) {
        SettingsColumn {
            SettingsHeader(title = "Connections", onBack = actions.onBack)
            when (state) {
                ConnectionsUiState.Loading -> SettingsLoadingRows(rows = 4)

                ConnectionsUiState.Offline -> ErrorState(
                    title = "You're offline",
                    message = "Connect to the internet to manage your connections.",
                    onRetry = actions.onRetry
                )

                is ConnectionsUiState.Error -> ErrorState(
                    title = "Couldn't load your connections",
                    message = state.message,
                    onRetry = actions.onRetry
                )

                is ConnectionsUiState.Content -> ConnectionsContentColumn(state.content, actions)
            }
        }
        val content = (state as? ConnectionsUiState.Content)?.content
        val pending = content?.pendingDisconnect
        val pendingLabel = pending?.let(::settingsSourceLabel).orEmpty()
        SettingsConfirmSheet(
            visible = pending != null,
            title = "Disconnect $pendingLabel?",
            message = "This stops syncing from $pendingLabel and deletes its data from Fuelstride.",
            confirmLabel = "Disconnect",
            busy = content?.disconnectingProvider != null,
            onDismiss = actions.onDismissDisconnect,
            onConfirm = actions.onConfirmDisconnect
        )
    }
}

@Composable
private fun ConnectionsContentColumn(content: ConnectionsContent, actions: ConnectionsActions) {
    HealthConnectCard(content, actions.onSyncNow)
    SettingsSectionTitle("Cloud providers")
    SettingsNote("Connect providers for data Health Connect does not carry.")
    if (content.providers.isEmpty()) {
        SettingsCard {
            Text(
                text = "No cloud providers are available on this server yet.",
                role = TextRole.BodyMedium,
                colorRole = Role.OnSurfaceVariant
            )
        }
    } else {
        val busy = content.startingProvider != null || content.disconnectingProvider != null
        content.providers.forEach { provider ->
            ProviderCard(
                provider = provider,
                starting = content.startingProvider == provider.provider,
                disconnecting = content.disconnectingProvider == provider.provider,
                busy = busy,
                onConnect = { actions.onConnect(provider.provider) },
                onRequestDisconnect = { actions.onRequestDisconnect(provider.provider) }
            )
        }
    }
    FileImportSection(content.importState, actions.onPickFile)
}

@Composable
private fun HealthConnectCard(content: ConnectionsContent, onSyncNow: () -> Unit) {
    SettingsCard {
        Text(text = "Health Connect", role = TextRole.TitleMedium, colorRole = Role.OnSurface)
        Text(
            text = healthStatusText(content.healthState),
            role = TextRole.BodyMedium,
            colorRole = if (content.healthState == HealthStoreState.GRANTED) Role.Primary else Role.OnSurfaceVariant
        )
        Text(
            text = content.lastHealthSyncLabel,
            role = TextRole.BodySmall,
            colorRole = Role.OnSurfaceVariant
        )
        if (content.healthState == HealthStoreState.NEEDS_PERMISSION) {
            Text(
                text = "Allow Health Connect in onboarding or in Health Connect settings to sync.",
                role = TextRole.BodySmall,
                colorRole = Role.OnSurfaceVariant
            )
        }
        SettingsNote(settingsSourcePolicyNote(SourceId.HEALTH_CONNECT))
        Button(
            text = if (content.syncingHealth) "Syncing…" else "Sync now",
            onClick = onSyncNow,
            modifier = Modifier.fillMaxWidth(),
            symbol = FuelstrideSymbols.Refresh,
            style = ButtonStyle.Tonal,
            enabled = content.healthState == HealthStoreState.GRANTED && !content.syncingHealth
        )
    }
}

private fun healthStatusText(state: HealthStoreState): String = when (state) {
    HealthStoreState.CHECKING -> "Checking Health Connect…"
    HealthStoreState.GRANTED -> "Allowed"
    HealthStoreState.NEEDS_PERMISSION -> "Permission needed"
    HealthStoreState.UPDATE_REQUIRED -> "Update Health Connect"
    HealthStoreState.UNAVAILABLE -> "Not available on this device"
}

@Composable
private fun ProviderCard(
    provider: ProviderItemUi,
    starting: Boolean,
    disconnecting: Boolean,
    busy: Boolean,
    onConnect: () -> Unit,
    onRequestDisconnect: () -> Unit
) {
    SettingsCard {
        Row(
            modifier = Modifier.fillMaxWidth(),
            verticalAlignment = Alignment.CenterVertically,
            horizontalArrangement = Arrangement.SpaceBetween
        ) {
            Text(text = provider.label, role = TextRole.TitleMedium, colorRole = Role.OnSurface)
            Text(
                text = if (!provider.available) "Not available on this server" else provider.statusLabel,
                role = TextRole.LabelMedium,
                colorRole = if (provider.connected) Role.Primary else Role.OnSurfaceVariant
            )
        }
        provider.lastSyncedLabel?.let { label ->
            Text(text = label, role = TextRole.BodySmall, colorRole = Role.OnSurfaceVariant)
        }
        if (!provider.attribution.isNullOrBlank()) {
            Text(
                text = provider.attribution,
                role = TextRole.BodySmall,
                colorRole = Role.OnSurfaceVariant
            )
        }
        SettingsNote(provider.policyNote)
        if (provider.connected) {
            Button(
                text = if (disconnecting) "Disconnecting…" else "Disconnect",
                onClick = onRequestDisconnect,
                modifier = Modifier.fillMaxWidth(),
                style = ButtonStyle.Outlined,
                enabled = !busy,
                role = Role.Error
            )
        } else if (provider.takesKey) {
            SettingsNote("Connects with your own ${provider.label} key, which this app can't take yet.")
        } else {
            Button(
                text = if (starting) "Opening…" else "Connect",
                onClick = onConnect,
                modifier = Modifier.fillMaxWidth(),
                style = ButtonStyle.Tonal,
                enabled = provider.available && !busy
            )
        }
    }
}

@Composable
private fun FileImportSection(importState: FileImportState, onPickFile: () -> Unit) {
    SettingsSectionTitle("Import a file")
    SettingsNote("Import workouts from FIT, GPX or TCX files, up to 25 MB each.")
    when (importState) {
        FileImportState.Idle -> Unit

        is FileImportState.Uploading -> Text(
            text = "Importing ${importState.filename}…",
            role = TextRole.BodyMedium,
            colorRole = Role.OnSurfaceVariant
        )

        is FileImportState.Started -> {
            ActivityLine(
                label = "Import started",
                symbol = FuelstrideSymbols.CheckCircle,
                colorRole = Role.Primary
            )
            Text(
                text = "${importState.filename} is being processed. You'll see it in Train when it's ready.",
                role = TextRole.BodyMedium
            )
        }

        is FileImportState.Error -> Text(
            text = "Couldn't import that file.",
            role = TextRole.BodyMedium,
            colorRole = Role.Error
        )
    }
    SettingsNote(settingsSourcePolicyNote(SourceId.FILE_IMPORT))
    Button(
        text = "Choose file",
        onClick = onPickFile,
        modifier = Modifier.fillMaxWidth(),
        style = ButtonStyle.Outlined,
        symbol = FuelstrideSymbols.Checklist,
        enabled = importState !is FileImportState.Uploading
    )
}
