@file:Suppress("LongParameterList", "LongMethod")

package nz.fuelstride.app.feature.onboarding

import androidx.compose.foundation.layout.Column
import androidx.compose.foundation.layout.Spacer
import androidx.compose.foundation.layout.fillMaxWidth
import androidx.compose.foundation.layout.height
import androidx.compose.foundation.layout.padding
import androidx.compose.runtime.Composable
import androidx.compose.ui.Modifier
import androidx.compose.ui.unit.dp
import nz.fuelstride.design.Button
import nz.fuelstride.design.ButtonStyle
import nz.fuelstride.design.Picker
import nz.fuelstride.design.Role
import nz.fuelstride.design.Text
import nz.fuelstride.design.TextField
import nz.fuelstride.design.TextRole

/** About you: birth year, sex, height and weight; all optional, with why each helps. */
@Composable
fun AboutYouScreen(
    state: AboutYouUiState,
    onBirthYearChange: (String) -> Unit,
    onSexChange: (Int) -> Unit,
    onHeightChange: (String) -> Unit,
    onWeightChange: (String) -> Unit,
    onSave: () -> Unit,
    onSkip: () -> Unit,
    onBack: () -> Unit
) {
    OnboardingStepLayout(
        step = OnboardingStep.ABOUT_YOU,
        title = "About you",
        question = "A bit about you.",
        errorTitle = "Couldn't save your details",
        error = state.errorMessage,
        subtitle = "Everything here is optional. Each one helps the numbers make sense.",
        onBack = onBack
    ) {
        TextField(
            value = state.birthYear,
            onValueChange = onBirthYearChange,
            label = "Birth year (optional)",
            placeholder = "e.g. 1990",
            supportingText = "Used to estimate energy needs and safe training ranges.",
            errorMessage = state.birthYearError,
            enabled = !state.isLoading
        )
        Spacer(modifier = Modifier.height(12.dp))
        Picker(
            options = AboutYouSexOptions,
            selectedIndex = state.sexIndex,
            onSelect = onSexChange,
            label = "Sex (optional)",
            enabled = !state.isLoading
        )
        SupportingNote(
            text = "Used for energy estimates. Choose prefer not to say if you'd rather not.",
            modifier = Modifier.padding(top = 4.dp)
        )
        Spacer(modifier = Modifier.height(12.dp))
        TextField(
            value = state.heightCm,
            onValueChange = onHeightChange,
            label = "Height in centimetres (optional)",
            placeholder = "e.g. 175",
            supportingText = "Used with weight to estimate training load and energy.",
            errorMessage = state.heightError,
            enabled = !state.isLoading
        )
        Spacer(modifier = Modifier.height(12.dp))
        TextField(
            value = state.weightKg,
            onValueChange = onWeightChange,
            label = "Weight in kilograms (optional)",
            placeholder = "e.g. 72.5",
            supportingText = "Used to estimate energy needs for each day type.",
            errorMessage = state.weightError,
            enabled = !state.isLoading
        )
        Spacer(modifier = Modifier.height(24.dp))
        Button(
            text = if (state.isLoading) "Saving…" else "Continue",
            onClick = onSave,
            modifier = Modifier.fillMaxWidth(),
            enabled = !state.isLoading
        )
        Column(modifier = Modifier.fillMaxWidth()) {
            Button(
                text = "Skip for now",
                onClick = onSkip,
                style = ButtonStyle.Text,
                enabled = !state.isLoading
            )
        }
        Text(
            text = "You can change or add these later in Settings.",
            role = TextRole.BodySmall,
            colorRole = Role.OnSurfaceVariant
        )
    }
}
