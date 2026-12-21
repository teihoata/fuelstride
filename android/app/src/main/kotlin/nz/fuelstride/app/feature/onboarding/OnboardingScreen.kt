package nz.fuelstride.app.feature.onboarding

import androidx.compose.runtime.Composable
import androidx.compose.ui.Modifier
import androidx.compose.ui.res.stringResource
import androidx.navigation.NavGraphBuilder
import androidx.navigation.compose.composable
import nz.fuelstride.app.R
import nz.fuelstride.app.navigation.Routes
import nz.fuelstride.design.EmptyState

fun NavGraphBuilder.onboardingGraph() {
    composable(Routes.ONBOARDING) {
        OnboardingScreen()
    }
}

@Composable
private fun OnboardingScreen(modifier: Modifier = Modifier) {
    EmptyState(title = stringResource(R.string.feature_onboarding), modifier = modifier)
}
