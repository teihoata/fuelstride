@file:Suppress("LongMethod")

package nz.fuelstride.app.feature.onboarding

import androidx.compose.foundation.layout.Spacer
import androidx.compose.foundation.layout.fillMaxWidth
import androidx.compose.foundation.layout.height
import androidx.compose.runtime.Composable
import androidx.compose.ui.Modifier
import androidx.compose.ui.unit.dp
import nz.fuelstride.design.Banner
import nz.fuelstride.design.Button
import nz.fuelstride.design.ButtonStyle
import nz.fuelstride.design.Card
import nz.fuelstride.design.FuelstrideSymbols
import nz.fuelstride.design.Role
import nz.fuelstride.design.SurfaceLevel
import nz.fuelstride.design.Text
import nz.fuelstride.design.TextRole

/** Offer to generate the first plan, or move on to Today. */
@Composable
fun FirstPlanScreen(
    state: FirstPlanUiState,
    onGenerate: () -> Unit,
    onFinish: () -> Unit,
    onBack: () -> Unit
) {
    OnboardingStepLayout(
        step = OnboardingStep.FIRST_PLAN,
        title = "Your first plan",
        subtitle = if (state.hasGoal) {
            "Turn your goal into a training plan you can review before it starts."
        } else {
            "A training plan needs a goal first."
        },
        onBack = onBack
    ) {
        OnboardingErrorBanner(state.errorMessage, title = "Couldn't start your plan")
        when {
            !state.hasGoal -> {
                Card(tonalLevel = SurfaceLevel.Low) {
                    Text(
                        text = "Add a goal and Fuelstride can build a plan around your week. " +
                            "You can set one up from Today.",
                        role = TextRole.BodyMedium,
                        colorRole = Role.OnSurfaceVariant
                    )
                }
                Spacer(modifier = Modifier.height(20.dp))
                Button(
                    text = "Go to Today",
                    onClick = onFinish,
                    modifier = Modifier.fillMaxWidth()
                )
            }

            !state.aiConsentOn -> {
                Card(tonalLevel = SurfaceLevel.Low) {
                    Text(
                        text = "AI features are off, so Fuelstride won't send your data to build a plan. " +
                            "You can turn AI features on later in Settings.",
                        role = TextRole.BodyMedium,
                        colorRole = Role.OnSurfaceVariant
                    )
                }
                Spacer(modifier = Modifier.height(20.dp))
                Button(
                    text = "Go to Today",
                    onClick = onFinish,
                    modifier = Modifier.fillMaxWidth()
                )
            }

            state.started -> {
                Card(tonalLevel = SurfaceLevel.Low) {
                    Text(
                        text = "We're building your plan for ${state.goalTitle ?: "your goal"}. " +
                            "You'll find it on Today when it's ready to review.",
                        role = TextRole.BodyMedium,
                        colorRole = Role.OnSurfaceVariant
                    )
                }
                Spacer(modifier = Modifier.height(12.dp))
                Banner(
                    title = "Plan generation started",
                    symbol = FuelstrideSymbols.CheckCircle,
                    role = Role.PrimaryContainer
                )
                Spacer(modifier = Modifier.height(20.dp))
                Button(
                    text = "Go to Today",
                    onClick = onFinish,
                    modifier = Modifier.fillMaxWidth()
                )
            }

            else -> {
                Card(tonalLevel = SurfaceLevel.Low) {
                    Text(
                        text = "Goal: ${state.goalTitle ?: "your goal"}",
                        role = TextRole.TitleMedium,
                        colorRole = Role.OnSurface
                    )
                    Spacer(modifier = Modifier.height(4.dp))
                    Text(
                        text = "Fuelstride will use your goal, availability and connected data to draft " +
                            "a week-by-week plan. You review it before anything starts.",
                        role = TextRole.BodyMedium,
                        colorRole = Role.OnSurfaceVariant
                    )
                }
                Spacer(modifier = Modifier.height(20.dp))
                Button(
                    text = if (state.isGenerating) "Starting…" else "Generate my first plan",
                    onClick = onGenerate,
                    modifier = Modifier.fillMaxWidth(),
                    enabled = !state.isGenerating
                )
                Spacer(modifier = Modifier.height(8.dp))
                Button(
                    text = "Not now",
                    onClick = onFinish,
                    modifier = Modifier.fillMaxWidth(),
                    style = ButtonStyle.Outlined,
                    enabled = !state.isGenerating
                )
            }
        }
    }
}
