@file:Suppress("LongParameterList", "LongMethod")

package nz.fuelstride.app.feature.onboarding

import androidx.compose.foundation.layout.Arrangement
import androidx.compose.foundation.layout.Column
import androidx.compose.foundation.layout.Row
import androidx.compose.foundation.layout.Spacer
import androidx.compose.foundation.layout.fillMaxWidth
import androidx.compose.foundation.layout.height
import androidx.compose.foundation.layout.padding
import androidx.compose.foundation.layout.width
import androidx.compose.runtime.Composable
import androidx.compose.ui.Alignment
import androidx.compose.ui.Modifier
import androidx.compose.ui.unit.dp
import nz.fuelstride.core.model.SourceId
import nz.fuelstride.design.Button
import nz.fuelstride.design.ButtonStyle
import nz.fuelstride.design.Card
import nz.fuelstride.design.FuelstrideSymbols
import nz.fuelstride.design.Role
import nz.fuelstride.design.Skeleton
import nz.fuelstride.design.SurfaceLevel
import nz.fuelstride.design.Text
import nz.fuelstride.design.TextRole

/** Connect sources: Health Connect rationale and permission, cloud providers, file import. */
@Composable
fun ConnectSourcesScreen(
    state: ConnectSourcesUiState,
    onRequestHealthPermission: () -> Unit,
    onRetryHealth: () -> Unit,
    onRetryConnections: () -> Unit,
    onConnectProvider: (SourceId) -> Unit,
    onPickFile: () -> Unit,
    onContinue: () -> Unit,
    onBack: () -> Unit
) {
    OnboardingStepLayout(
        step = OnboardingStep.CONNECT_SOURCES,
        title = "Connect your sources",
        question = "Bring your training in.",
        errorTitle = if (state.providerError != null) "Couldn't open that provider" else "Couldn't import that file",
        error = connectSourcesError(state),
        subtitle = "Fuelstride reads only from the sources you choose. You can add or remove them later.",
        onBack = onBack
    ) {
        HealthConnectCard(state, onRequestHealthPermission, onRetryHealth)
        SectionTitle("Cloud providers")
        SupportingNote("Only providers available on this server are shown.")
        Spacer(modifier = Modifier.height(8.dp))
        CloudProviders(state, onRetryConnections, onConnectProvider)
        SectionTitle("Import a file")
        SupportingNote("Import workouts from FIT, GPX or TCX files, up to 25 MB each.")
        Spacer(modifier = Modifier.height(8.dp))
        when (val importState = state.importState) {
            ImportState.Idle -> Unit

            is ImportState.Uploading -> {
                Text(
                    text = "Importing ${importState.filename}…",
                    role = TextRole.BodyMedium,
                    colorRole = Role.OnSurfaceVariant
                )
                Spacer(modifier = Modifier.height(8.dp))
            }

            is ImportState.Started -> {
                ScallopRow(
                    symbol = FuelstrideSymbols.CheckCircle,
                    title = "Import started",
                    body = "${importState.filename} is being processed. You'll see it in Train when it's ready."
                )
                Spacer(modifier = Modifier.height(8.dp))
            }
        }
        Button(
            text = "Choose file",
            onClick = onPickFile,
            style = ButtonStyle.Outlined,
            enabled = state.importState !is ImportState.Uploading,
            symbol = FuelstrideSymbols.Checklist
        )
        Spacer(modifier = Modifier.height(24.dp))
        Button(
            text = "Continue",
            onClick = onContinue,
            modifier = Modifier.fillMaxWidth()
        )
    }
}

/** Both failures can stand at once, so the one toast carries each of them. */
internal fun connectSourcesError(state: ConnectSourcesUiState): String? {
    val provider = state.providerError ?: return state.importError
    val imported = state.importError ?: return provider
    return "$provider Couldn't import that file. $imported"
}

@Composable
private fun HealthConnectCard(
    state: ConnectSourcesUiState,
    onRequestHealthPermission: () -> Unit,
    onRetryHealth: () -> Unit
) {
    Card(tonalLevel = SurfaceLevel.Low) {
        Row(verticalAlignment = Alignment.CenterVertically) {
            Text(text = "Health Connect", role = TextRole.TitleMedium, colorRole = Role.OnSurface)
        }
        Spacer(modifier = Modifier.height(4.dp))
        Text(
            text = "Fuelstride reads workouts, heart rate and resting heart rate, HRV, sleep, steps, " +
                "VO2 max, weight, body fat, active and total energy from Health Connect. It only " +
                "leaves your phone when you choose to sync it to your account.",
            role = TextRole.BodyMedium,
            colorRole = Role.OnSurfaceVariant
        )
        Spacer(modifier = Modifier.height(12.dp))
        when (state.healthAvailability) {
            null -> {
                Skeleton(modifier = Modifier.fillMaxWidth().height(48.dp))
                Spacer(modifier = Modifier.height(8.dp))
                Text(
                    text = "Checking Health Connect…",
                    role = TextRole.BodySmall,
                    colorRole = Role.OnSurfaceVariant
                )
            }

            HealthConnectAvailability.UpdateRequired -> {
                ScallopRow(
                    symbol = FuelstrideSymbols.Warning,
                    title = "Update Health Connect",
                    body = "Update Health Connect from the Play Store to allow access.",
                    filled = false
                )
                Spacer(modifier = Modifier.height(8.dp))
                Button(text = "Check again", onClick = onRetryHealth, style = ButtonStyle.Text)
            }

            HealthConnectAvailability.Unavailable -> ScallopRow(
                symbol = FuelstrideSymbols.Info,
                title = "Health Connect isn't available on this device",
                body = "You can still connect a cloud provider or import a file.",
                filled = false
            )

            HealthConnectAvailability.Available -> when (state.healthPermission) {
                HealthPermissionStatus.GRANTED -> ScallopRow(
                    symbol = FuelstrideSymbols.CheckCircle,
                    title = "Health Connect allowed",
                    body = "Your health data can sync when you sync or open Today."
                )

                HealthPermissionStatus.REQUESTING, HealthPermissionStatus.CHECKING -> Skeleton(
                    modifier = Modifier.fillMaxWidth().height(48.dp)
                )

                HealthPermissionStatus.NEEDS_PERMISSION, HealthPermissionStatus.DENIED -> Column {
                    if (state.healthPermission == HealthPermissionStatus.DENIED) {
                        ScallopRow(
                            symbol = FuelstrideSymbols.Info,
                            title = "Permission not given",
                            body = "You can allow Health Connect later in Android settings.",
                            filled = false
                        )
                        Spacer(modifier = Modifier.height(8.dp))
                    }
                    Button(
                        text = if (state.healthPermission == HealthPermissionStatus.DENIED) {
                            "Ask again"
                        } else {
                            "Allow Health Connect"
                        },
                        onClick = onRequestHealthPermission,
                        style = ButtonStyle.Filled
                    )
                }
            }
        }
    }
}

@Composable
private fun CloudProviders(
    state: ConnectSourcesUiState,
    onRetryConnections: () -> Unit,
    onConnectProvider: (SourceId) -> Unit
) {
    when {
        state.connectionsLoading -> {
            Skeleton(modifier = Modifier.fillMaxWidth().height(72.dp))
            Spacer(modifier = Modifier.height(8.dp))
            Skeleton(modifier = Modifier.fillMaxWidth().height(72.dp))
        }

        state.connectionsError != null -> {
            Card(tonalLevel = SurfaceLevel.Low) {
                Text(
                    text = "Couldn't load cloud providers",
                    role = TextRole.TitleSmall,
                    colorRole = Role.OnSurface
                )
                Spacer(modifier = Modifier.height(4.dp))
                Text(
                    text = state.connectionsError,
                    role = TextRole.BodySmall,
                    colorRole = Role.OnSurfaceVariant
                )
                Spacer(modifier = Modifier.height(8.dp))
                Button(text = "Try again", onClick = onRetryConnections, style = ButtonStyle.Tonal)
            }
        }

        state.providers.isEmpty() -> Card(tonalLevel = SurfaceLevel.Low) {
            Text(
                text = "No cloud providers are available right now.",
                role = TextRole.BodyMedium,
                colorRole = Role.OnSurfaceVariant
            )
        }

        else -> Column(verticalArrangement = Arrangement.spacedBy(12.dp)) {
            state.providers.forEach { provider ->
                ProviderCard(
                    item = provider,
                    starting = state.startingProvider == provider.provider,
                    disabled = state.startingProvider != null,
                    onConnect = { onConnectProvider(provider.provider) }
                )
            }
        }
    }
}

@Composable
private fun ProviderCard(item: ProviderItem, starting: Boolean, disabled: Boolean, onConnect: () -> Unit) {
    Card(tonalLevel = SurfaceLevel.Low) {
        Row(
            modifier = Modifier.fillMaxWidth(),
            verticalAlignment = Alignment.CenterVertically
        ) {
            Column(modifier = Modifier.weight(1f)) {
                Text(text = item.label, role = TextRole.TitleMedium, colorRole = Role.OnSurface)
                Spacer(modifier = Modifier.height(2.dp))
                Text(
                    text = if (item.connected) "Connected" else "Not connected",
                    role = TextRole.BodySmall,
                    colorRole = Role.OnSurfaceVariant
                )
                if (item.attribution != null) {
                    Text(
                        text = item.attribution,
                        role = TextRole.BodySmall,
                        colorRole = Role.OnSurfaceVariant
                    )
                }
            }
            Spacer(modifier = Modifier.width(12.dp))
            if (item.connected) {
                Text(
                    text = "Ready",
                    modifier = Modifier.padding(start = 8.dp),
                    role = TextRole.LabelLarge,
                    colorRole = Role.Primary
                )
            } else {
                Button(
                    text = if (starting) "Opening…" else "Connect",
                    onClick = onConnect,
                    style = ButtonStyle.Tonal,
                    enabled = !disabled
                )
            }
        }
    }
}
