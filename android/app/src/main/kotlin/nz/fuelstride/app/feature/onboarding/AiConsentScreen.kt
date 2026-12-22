@file:Suppress("LongParameterList", "LongMethod")

package nz.fuelstride.app.feature.onboarding

import androidx.compose.foundation.layout.Column
import androidx.compose.foundation.layout.Spacer
import androidx.compose.foundation.layout.fillMaxWidth
import androidx.compose.foundation.layout.height
import androidx.compose.runtime.Composable
import androidx.compose.ui.Modifier
import androidx.compose.ui.unit.dp
import nz.fuelstride.core.model.SourceId
import nz.fuelstride.design.Banner
import nz.fuelstride.design.Button
import nz.fuelstride.design.ButtonStyle
import nz.fuelstride.design.Card
import nz.fuelstride.design.FuelstrideSymbols
import nz.fuelstride.design.Role
import nz.fuelstride.design.Skeleton
import nz.fuelstride.design.SurfaceLevel
import nz.fuelstride.design.Switch
import nz.fuelstride.design.Text
import nz.fuelstride.design.TextRole

/** AI consent: what is sent, to whom, a toggle per source, and a clear "not now". */
@Composable
fun AiConsentScreen(
    state: AiConsentUiState,
    onToggle: (SourceId, Boolean) -> Unit,
    onRetryOptions: () -> Unit,
    onEnableAi: () -> Unit,
    onNotNow: () -> Unit,
    onBack: () -> Unit
) {
    OnboardingStepLayout(
        step = OnboardingStep.AI_CONSENT,
        title = "AI features",
        subtitle = "AI features build plans and power the coach. Nothing is sent unless you allow it.",
        onBack = onBack
    ) {
        OnboardingErrorBanner(state.errorMessage, title = "Couldn't save your choice")
        Card(tonalLevel = SurfaceLevel.Low) {
            Text(text = "What is sent", role = TextRole.TitleMedium, colorRole = Role.OnSurface)
            Spacer(modifier = Modifier.height(4.dp))
            Text(
                text = "Your profile, your goal, and summaries of your workouts and health metrics. " +
                    "Your email and exact birth date are never sent.",
                role = TextRole.BodyMedium,
                colorRole = Role.OnSurfaceVariant
            )
        }
        Spacer(modifier = Modifier.height(12.dp))
        Card(tonalLevel = SurfaceLevel.Low) {
            Text(text = "Who receives it", role = TextRole.TitleMedium, colorRole = Role.OnSurface)
            Spacer(modifier = Modifier.height(4.dp))
            Text(
                text = "Anthropic's Claude API or Google's Gemini API, called by Fuelstride's " +
                    "server for each request. If you add your own key, your data goes to that " +
                    "provider under your account and its terms; a free Gemini key may let Google " +
                    "use prompts to improve its products. Strava data is never used by AI.",
                role = TextRole.BodyMedium,
                colorRole = Role.OnSurfaceVariant
            )
        }
        SectionTitle("Sources to include")
        if (state.optionsError != null) {
            Spacer(modifier = Modifier.height(8.dp))
            Banner(
                title = "Couldn't load connected providers",
                message = state.optionsError,
                symbol = FuelstrideSymbols.Warning,
                role = Role.PrimaryContainer,
                actionLabel = "Try again",
                onAction = onRetryOptions
            )
        }
        Spacer(modifier = Modifier.height(8.dp))
        if (state.loadingOptions && state.options.isEmpty()) {
            Skeleton(modifier = Modifier.fillMaxWidth().height(64.dp))
            Spacer(modifier = Modifier.height(8.dp))
            Skeleton(modifier = Modifier.fillMaxWidth().height(64.dp))
        } else {
            Card(tonalLevel = SurfaceLevel.Low) {
                Column(modifier = Modifier.fillMaxWidth()) {
                    state.options.forEach { option ->
                        Switch(
                            checked = option.source in state.selected,
                            onCheckedChange = { checked -> onToggle(option.source, checked) },
                            label = option.label,
                            supportingText = option.description,
                            enabled = !state.isSaving
                        )
                    }
                }
            }
        }
        if (state.selected.isEmpty() && !state.isSaving) {
            Spacer(modifier = Modifier.height(8.dp))
            Text(
                text = "Choose at least one source, or choose Not now.",
                role = TextRole.BodySmall,
                colorRole = Role.Error
            )
        }
        Spacer(modifier = Modifier.height(20.dp))
        Button(
            text = if (state.isSaving) "Saving…" else "Allow AI features",
            onClick = onEnableAi,
            modifier = Modifier.fillMaxWidth(),
            enabled = state.selected.isNotEmpty() && !state.isSaving
        )
        Spacer(modifier = Modifier.height(8.dp))
        Button(
            text = "Not now",
            onClick = onNotNow,
            modifier = Modifier.fillMaxWidth(),
            style = ButtonStyle.Outlined,
            enabled = !state.isSaving
        )
        Spacer(modifier = Modifier.height(8.dp))
        Text(
            text = "Not now leaves AI features off. You can turn them on later in Settings.",
            role = TextRole.BodySmall,
            colorRole = Role.OnSurfaceVariant
        )
    }
}
