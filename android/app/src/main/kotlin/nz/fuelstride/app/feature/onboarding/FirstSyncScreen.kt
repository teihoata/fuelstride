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
import androidx.compose.ui.text.style.TextAlign
import androidx.compose.ui.unit.dp
import kotlin.math.roundToInt
import nz.fuelstride.design.ArcGauge
import nz.fuelstride.design.Button
import nz.fuelstride.design.ButtonStyle
import nz.fuelstride.design.ErrorState
import nz.fuelstride.design.Eyebrow
import nz.fuelstride.design.FuelstrideSymbols
import nz.fuelstride.design.HeroNumberStyle
import nz.fuelstride.design.Role
import nz.fuelstride.design.ScallopBadge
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
        question = "Getting your data ready.",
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
                    SyncGauge(fraction = 0f)
                    Eyebrow(text = "Starting")
                    Text(
                        text = "Preparing sync…",
                        role = TextRole.BodyLarge,
                        colorRole = Role.OnSurfaceVariant
                    )
                }

                is SyncUiPhase.Running -> {
                    SyncGauge(fraction = phase.fraction)
                    Eyebrow(text = "Syncing")
                    Text(text = phase.message, role = TextRole.BodyLarge)
                    Text(
                        text = "Keep Fuelstride open for a moment.",
                        role = TextRole.BodySmall,
                        colorRole = Role.OnSurfaceVariant
                    )
                }

                is SyncUiPhase.Done -> {
                    ScallopBadge(
                        contentDescription = "Sync done",
                        symbol = FuelstrideSymbols.CheckCircle,
                        filled = true,
                        size = 112.dp
                    )
                    Text(text = "Sync complete", role = TextRole.TitleLarge)
                    Text(
                        text = if (phase.uploaded == 0) {
                            "Nothing new to upload yet. New workouts will sync as they arrive."
                        } else {
                            "Uploaded ${phase.uploaded} queued " +
                                if (phase.uploaded == 1) "record." else "records."
                        },
                        role = TextRole.BodyLarge,
                        colorRole = Role.OnSurfaceVariant,
                        textAlign = TextAlign.Center
                    )
                    Button(
                        text = "Continue",
                        onClick = onContinue,
                        modifier = Modifier.fillMaxWidth()
                    )
                }

                is SyncUiPhase.Failed -> ErrorState(
                    title = "Sync didn't finish",
                    message = phase.message,
                    onRetry = onRetry
                )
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

@Composable
private fun SyncGauge(fraction: Float) {
    ArcGauge(
        value = (fraction * 100).roundToInt(),
        label = "Sync progress",
        style = HeroNumberStyle.HeroSmall,
        colorRole = Role.Tertiary
    )
}
