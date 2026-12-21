package nz.fuelstride.app.feature.onboarding

import androidx.compose.foundation.layout.Arrangement
import androidx.compose.foundation.layout.Column
import androidx.compose.foundation.layout.Row
import androidx.compose.foundation.layout.Spacer
import androidx.compose.foundation.layout.fillMaxWidth
import androidx.compose.foundation.layout.height
import androidx.compose.runtime.Composable
import androidx.compose.ui.Alignment
import androidx.compose.ui.Modifier
import androidx.compose.ui.graphics.vector.ImageVector
import androidx.compose.ui.unit.dp
import nz.fuelstride.design.Button
import nz.fuelstride.design.Card
import nz.fuelstride.design.FuelstrideSymbols
import nz.fuelstride.design.Icon
import nz.fuelstride.design.Role
import nz.fuelstride.design.Text
import nz.fuelstride.design.TextRole

/** Welcome: what Fuelstride does, in three short points. */
@Composable
fun WelcomeScreen(onGetStarted: () -> Unit) {
    OnboardingStepLayout(
        step = OnboardingStep.WELCOME,
        title = "Fuelstride",
        subtitle = "Training, fuel and groceries that fit your goal."
    ) {
        WelcomePoint(
            symbol = FuelstrideSymbols.DirectionsRun,
            title = "See your training in one place",
            body = "Workouts, sleep and recovery from your health store and the apps you already use."
        )
        Spacer(modifier = Modifier.height(12.dp))
        WelcomePoint(
            symbol = FuelstrideSymbols.Restaurant,
            title = "Fuel your day",
            body = "Meals that match your training, with a grocery list for your week."
        )
        Spacer(modifier = Modifier.height(12.dp))
        WelcomePoint(
            symbol = FuelstrideSymbols.SmartToy,
            title = "Get a plan that adapts",
            body = "A training plan and a coach that explain why, and ask before changing your plan."
        )
        Spacer(modifier = Modifier.height(24.dp))
        Button(
            text = "Get started",
            onClick = onGetStarted,
            modifier = Modifier.fillMaxWidth()
        )
    }
}

@Composable
private fun WelcomePoint(symbol: ImageVector, title: String, body: String) {
    Card {
        Row(
            modifier = Modifier.fillMaxWidth(),
            horizontalArrangement = Arrangement.spacedBy(12.dp),
            verticalAlignment = Alignment.Top
        ) {
            Icon(symbol = symbol, contentDescription = null, tintRole = Role.Primary)
            Column(modifier = Modifier.weight(1f)) {
                Text(text = title, role = TextRole.TitleMedium, colorRole = Role.OnSurface)
                Spacer(modifier = Modifier.height(4.dp))
                Text(text = body, role = TextRole.BodyMedium, colorRole = Role.OnSurfaceVariant)
            }
        }
    }
}
