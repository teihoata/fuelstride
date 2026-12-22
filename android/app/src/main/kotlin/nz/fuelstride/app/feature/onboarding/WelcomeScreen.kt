package nz.fuelstride.app.feature.onboarding

import androidx.compose.foundation.layout.Arrangement
import androidx.compose.foundation.layout.Column
import androidx.compose.foundation.layout.Spacer
import androidx.compose.foundation.layout.fillMaxWidth
import androidx.compose.foundation.layout.height
import androidx.compose.runtime.Composable
import androidx.compose.ui.Modifier
import androidx.compose.ui.unit.dp
import nz.fuelstride.design.Button
import nz.fuelstride.design.Energy
import nz.fuelstride.design.FuelstrideSymbols

/** Welcome: what Fuelstride does, in three short points. */
@Composable
fun WelcomeScreen(onGetStarted: () -> Unit) {
    OnboardingStepLayout(
        step = OnboardingStep.WELCOME,
        title = "Fuelstride",
        question = "Train hard. Eat for it.",
        subtitle = "Training, fuel and groceries that fit your goal."
    ) {
        Column(verticalArrangement = Arrangement.spacedBy(16.dp)) {
            ScallopRow(
                symbol = FuelstrideSymbols.DirectionsRun,
                title = "See your training in one place",
                body = "Workouts, sleep and recovery from your health store and the apps you already use.",
                energy = Energy.Stride
            )
            ScallopRow(
                symbol = FuelstrideSymbols.Restaurant,
                title = "Fuel your day",
                body = "Meals that match your training, with a grocery list for your week.",
                energy = Energy.Fuel
            )
            ScallopRow(
                symbol = FuelstrideSymbols.SmartToy,
                title = "Get a plan that adapts",
                body = "A training plan and a coach that explain why, and ask before changing your plan.",
                energy = Energy.Dusk
            )
        }
        Spacer(modifier = Modifier.height(32.dp))
        Button(
            text = "Get started",
            onClick = onGetStarted,
            modifier = Modifier.fillMaxWidth()
        )
    }
}
