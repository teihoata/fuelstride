@file:Suppress("LongParameterList", "LongMethod")

package nz.fuelstride.app.feature.onboarding

import androidx.compose.foundation.layout.Arrangement
import androidx.compose.foundation.layout.Column
import androidx.compose.foundation.layout.Row
import androidx.compose.foundation.layout.Spacer
import androidx.compose.foundation.layout.fillMaxWidth
import androidx.compose.foundation.layout.height
import androidx.compose.foundation.layout.padding
import androidx.compose.foundation.layout.size
import androidx.compose.foundation.shape.CircleShape
import androidx.compose.material3.CircularProgressIndicator
import androidx.compose.runtime.Composable
import androidx.compose.ui.Alignment
import androidx.compose.ui.Modifier
import androidx.compose.ui.semantics.LiveRegionMode
import androidx.compose.ui.semantics.liveRegion
import androidx.compose.ui.semantics.semantics
import androidx.compose.ui.unit.dp
import nz.fuelstride.design.Button
import nz.fuelstride.design.ButtonStyle
import nz.fuelstride.design.ErrorState
import nz.fuelstride.design.FuelstrideSymbols
import nz.fuelstride.design.Role
import nz.fuelstride.design.Skeleton
import nz.fuelstride.design.Text
import nz.fuelstride.design.TextField
import nz.fuelstride.design.TextRole

/** Sign in with Google, or with an email address then a 6-digit code, as the server allows. */
@Composable
fun SignInScreen(
    state: SignInUiState,
    onEmailChange: (String) -> Unit,
    onCodeChange: (String) -> Unit,
    onRequestCode: () -> Unit,
    onResendCode: () -> Unit,
    onVerifyCode: () -> Unit,
    onBackToEmail: () -> Unit,
    onBack: () -> Unit,
    onContinueWithGoogle: () -> Unit = {},
    onRetryMethods: () -> Unit = {}
) {
    val methods = (state.methods as? SignInMethodsState.Ready)?.methods
    val onCode = state.phase == SignInPhase.CODE
    OnboardingStepLayout(
        step = OnboardingStep.SIGN_IN,
        title = "Sign in",
        question = if (onCode) "Check your email." else "Let's get you in.",
        notice = state.notice,
        errorTitle = "Couldn't sign in",
        error = state.errorMessage,
        subtitle = methods?.let(::signInSubtitle),
        onBack = if (onCode) onBackToEmail else onBack,
        // With one button to show, the field takes the spare height and the button sits by the thumb.
        hugContent = !onCode && methods?.google == true && !methods.emailCode
    ) {
        if (onCode) {
            CodeEntry(state, onCodeChange, onVerifyCode, onResendCode, onBackToEmail)
        } else {
            SignInChoices(state, onEmailChange, onRequestCode, onContinueWithGoogle, onRetryMethods)
        }
    }
}

@Composable
private fun SignInChoices(
    state: SignInUiState,
    onEmailChange: (String) -> Unit,
    onRequestCode: () -> Unit,
    onContinueWithGoogle: () -> Unit,
    onRetryMethods: () -> Unit
) {
    when (val loaded = state.methods) {
        SignInMethodsState.Loading -> MethodsLoading()

        is SignInMethodsState.Failed -> ErrorState(
            title = if (loaded.offline) "You're offline." else "Can't reach sign-in.",
            message = if (loaded.offline) {
                "Check your connection and try again."
            } else {
                "The server didn't answer as expected. Try again in a moment."
            },
            onRetry = onRetryMethods
        )

        is SignInMethodsState.Ready -> {
            val (google, emailCode) = loaded.methods
            if (!google && !emailCode) {
                ErrorState(
                    title = "Sign-in isn't set up.",
                    message = "This server has no way to sign in switched on. Ask whoever runs it.",
                    retryLabel = "Check again",
                    onRetry = onRetryMethods
                )
            }
            state.googleError?.let { GoogleError(it) }
            if (google) GoogleEntry(state, onContinueWithGoogle)
            if (google && emailCode) {
                SectionTitle(text = "Or use your email")
                SupportingNote(text = EMAIL_CODE_COPY, modifier = Modifier.padding(bottom = 12.dp))
            }
            if (emailCode) EmailEntry(state, onEmailChange, onRequestCode, secondChoice = google)
        }
    }
}

private fun signInSubtitle(methods: SignInMethods): String? = when {
    methods.google && !methods.emailCode -> "No password. Use your Google account."
    !methods.google && methods.emailCode -> EMAIL_CODE_COPY
    else -> null
}

@Composable
private fun MethodsLoading() {
    Skeleton(
        modifier = Modifier.fillMaxWidth().height(56.dp),
        shape = CircleShape,
        contentDescription = "Loading ways to sign in"
    )
    Spacer(modifier = Modifier.height(16.dp))
    Skeleton(modifier = Modifier.fillMaxWidth().height(56.dp))
}

@Composable
private fun GoogleError(message: String) {
    Text(
        text = message,
        modifier = Modifier
            .padding(bottom = 12.dp)
            .semantics { liveRegion = LiveRegionMode.Polite },
        role = TextRole.BodyLarge,
        colorRole = Role.Error
    )
}

@Composable
private fun GoogleEntry(state: SignInUiState, onContinueWithGoogle: () -> Unit) {
    GoogleButton(
        onClick = onContinueWithGoogle,
        enabled = !state.isStartingGoogle && !state.isCompletingGoogle && !state.isLoading
    )
    if (state.isStartingGoogle || state.isCompletingGoogle) {
        Row(
            modifier = Modifier
                .padding(top = 12.dp)
                .semantics(mergeDescendants = true) { liveRegion = LiveRegionMode.Polite },
            horizontalArrangement = Arrangement.spacedBy(12.dp),
            verticalAlignment = Alignment.CenterVertically
        ) {
            CircularProgressIndicator(modifier = Modifier.size(20.dp), strokeWidth = 2.dp)
            Text(
                text = if (state.isCompletingGoogle) "Signing you in…" else "Opening Google…",
                role = TextRole.BodyMedium,
                colorRole = Role.OnSurfaceVariant
            )
        }
    }
}

@Composable
private fun EmailEntry(
    state: SignInUiState,
    onEmailChange: (String) -> Unit,
    onRequestCode: () -> Unit,
    secondChoice: Boolean
) {
    val enabled = !state.isLoading && !state.isCompletingGoogle
    TextField(
        value = state.email,
        onValueChange = onEmailChange,
        label = "Email",
        placeholder = "you@example.com",
        supportingText = "We only use this address for signing in.",
        errorMessage = state.emailError,
        enabled = enabled,
        leadingSymbol = FuelstrideSymbols.AccountCircle
    )
    Spacer(modifier = Modifier.height(16.dp))
    Button(
        text = if (state.isLoading) "Sending…" else "Send code",
        onClick = onRequestCode,
        modifier = Modifier.fillMaxWidth(),
        style = if (secondChoice) ButtonStyle.Tonal else ButtonStyle.Filled,
        enabled = enabled
    )
}

@Composable
private fun CodeEntry(
    state: SignInUiState,
    onCodeChange: (String) -> Unit,
    onVerifyCode: () -> Unit,
    onResendCode: () -> Unit,
    onBackToEmail: () -> Unit
) {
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

private const val EMAIL_CODE_COPY: String = "No password. We'll email you a 6-digit code."
