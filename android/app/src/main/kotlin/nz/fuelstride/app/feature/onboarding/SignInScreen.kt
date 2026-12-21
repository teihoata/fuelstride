@file:Suppress("LongParameterList", "LongMethod")

package nz.fuelstride.app.feature.onboarding

import androidx.compose.foundation.layout.Column
import androidx.compose.foundation.layout.Spacer
import androidx.compose.foundation.layout.fillMaxWidth
import androidx.compose.foundation.layout.height
import androidx.compose.runtime.Composable
import androidx.compose.ui.Modifier
import androidx.compose.ui.unit.dp
import nz.fuelstride.design.Banner
import nz.fuelstride.design.Button
import nz.fuelstride.design.ButtonStyle
import nz.fuelstride.design.FuelstrideSymbols
import nz.fuelstride.design.Role
import nz.fuelstride.design.Text
import nz.fuelstride.design.TextField
import nz.fuelstride.design.TextRole

/** Sign in: email, then a 6-digit code. */
@Composable
fun SignInScreen(
    state: SignInUiState,
    onEmailChange: (String) -> Unit,
    onCodeChange: (String) -> Unit,
    onRequestCode: () -> Unit,
    onResendCode: () -> Unit,
    onVerifyCode: () -> Unit,
    onBackToEmail: () -> Unit,
    onBack: () -> Unit
) {
    OnboardingStepLayout(
        step = OnboardingStep.SIGN_IN,
        title = "Sign in",
        subtitle = "No password. We'll email you a 6-digit code.",
        onBack = if (state.phase == SignInPhase.EMAIL) onBack else onBackToEmail
    ) {
        if (state.notice != null) {
            Banner(
                title = state.notice,
                symbol = FuelstrideSymbols.Info,
                role = Role.PrimaryContainer
            )
            Spacer(modifier = Modifier.height(12.dp))
        }
        OnboardingErrorBanner(state.errorMessage, title = "Couldn't sign in")
        when (state.phase) {
            SignInPhase.EMAIL -> {
                TextField(
                    value = state.email,
                    onValueChange = onEmailChange,
                    label = "Email",
                    placeholder = "you@example.com",
                    supportingText = "We only use this address for signing in.",
                    errorMessage = state.emailError,
                    enabled = !state.isLoading,
                    leadingSymbol = FuelstrideSymbols.AccountCircle
                )
                Spacer(modifier = Modifier.height(16.dp))
                Button(
                    text = if (state.isLoading) "Sending…" else "Send code",
                    onClick = onRequestCode,
                    modifier = Modifier.fillMaxWidth(),
                    enabled = !state.isLoading
                )
            }

            SignInPhase.CODE -> {
                Text(
                    text = "Enter the code we sent to ${state.email.trim()}.",
                    role = TextRole.BodyMedium,
                    colorRole = Role.OnSurfaceVariant
                )
                Spacer(modifier = Modifier.height(12.dp))
                TextField(
                    value = state.code,
                    onValueChange = onCodeChange,
                    label = "6-digit code",
                    supportingText = "The code expires after 10 minutes.",
                    errorMessage = state.codeError,
                    enabled = !state.isLoading
                )
                Spacer(modifier = Modifier.height(16.dp))
                Button(
                    text = if (state.isLoading) "Checking…" else "Verify and continue",
                    onClick = onVerifyCode,
                    modifier = Modifier.fillMaxWidth(),
                    enabled = !state.isLoading
                )
                Spacer(modifier = Modifier.height(8.dp))
                Column(modifier = Modifier.fillMaxWidth()) {
                    Button(
                        text = "Send a new code",
                        onClick = onResendCode,
                        style = ButtonStyle.Text,
                        enabled = !state.isLoading
                    )
                    Button(
                        text = "Use a different email",
                        onClick = onBackToEmail,
                        style = ButtonStyle.Text,
                        enabled = !state.isLoading
                    )
                }
            }
        }
    }
}
