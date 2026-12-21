@file:Suppress("LongMethod")

package nz.fuelstride.app.feature.onboarding

import androidx.compose.foundation.layout.Arrangement
import androidx.compose.foundation.layout.Column
import androidx.compose.foundation.layout.Spacer
import androidx.compose.foundation.layout.fillMaxWidth
import androidx.compose.foundation.layout.height
import androidx.compose.runtime.Composable
import androidx.compose.ui.Alignment
import androidx.compose.ui.Modifier
import androidx.compose.ui.unit.dp
import nz.fuelstride.design.Banner
import nz.fuelstride.design.Button
import nz.fuelstride.design.ButtonStyle
import nz.fuelstride.design.FuelstrideSymbols
import nz.fuelstride.design.Ring
import nz.fuelstride.design.Role
import nz.fuelstride.design.Text
import nz.fuelstride.design.TextRole

/** First sync with progress, a retry on failure and a way to continue. */
@Composable
fun FirstSyncScreen(
    state: FirstSyncUiState,
    onRetry: () -> Unit,
    onSkip: () -> Unit,
    onContinue: () -> Unit,
    onBack: () -> Unit
) {
    OnboardingStepLayout(
        step = OnboardingStep.FIRST_SYNC,
        title = "First sync",
        subtitle = "Fuelstride is getting your data ready.",
        onBack = onBack
    ) {
        Column(
            modifier = Modifier.fillMaxWidth(),
            horizontalAlignment = Alignment.CenterHorizontally,
            verticalArrangement = Arrangement.spacedBy(16.dp)
        ) {
            when (val phase = state.phase) {
                SyncUiPhase.Idle -> {
                    Ring(progress = 0f, label = "Sync progress", caption = "Starting")
                    Text(
                        text = "Preparing sync…",
                        role = TextRole.BodyMedium,
                        colorRole = Role.OnSurfaceVariant
                    )
                }

                is SyncUiPhase.Running -> {
                    Ring(
                        progress = phase.fraction,
                        label = "Sync progress",
                        caption = "Syncing"
                    )
                    Text(
                        text = phase.message,
                        role = TextRole.BodyMedium,
                        colorRole = Role.OnSurfaceVariant
                    )
                    Text(
                        text = "Keep Fuelstride open for a moment.",
                        role = TextRole.BodySmall,
                        colorRole = Role.OnSurfaceVariant
                    )
                }

                is SyncUiPhase.Done -> {
                    Ring(progress = 1f, label = "Sync progress", caption = "Done")
                    Banner(
                        title = "Sync complete",
                        message = if (phase.uploaded == 0) {
                            "Nothing new to upload yet. New workouts will sync as they arrive."
                        } else {
                            "Uploaded ${phase.uploaded} queued " +
                                if (phase.uploaded == 1) "record." else "records."
                        },
                        symbol = FuelstrideSymbols.CheckCircle,
                        role = Role.PrimaryContainer
                    )
                    Button(
                        text = "Continue",
                        onClick = onContinue,
                        modifier = Modifier.fillMaxWidth()
                    )
                }

                is SyncUiPhase.Failed -> {
                    Banner(
                        title = "Sync didn't finish",
                        message = phase.message,
                        symbol = FuelstrideSymbols.Warning,
                        role = Role.ErrorContainer
                    )
                    Button(
                        text = "Try again",
                        onClick = onRetry,
                        modifier = Modifier.fillMaxWidth(),
                        style = ButtonStyle.Tonal
                    )
                }
            }
            if (state.phase !is SyncUiPhase.Done) {
                Button(
                    text = "Skip for now",
                    onClick = onSkip,
                    modifier = Modifier.fillMaxWidth(),
                    style = ButtonStyle.Text
                )
            }
        }
        Spacer(modifier = Modifier.height(8.dp))
        Text(
            text = "You can sync again any time from Today or Settings.",
            role = TextRole.BodySmall,
            colorRole = Role.OnSurfaceVariant
        )
    }
}
