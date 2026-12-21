package nz.fuelstride.app.feature.coach

import androidx.compose.runtime.Composable
import androidx.compose.ui.Modifier
import androidx.compose.ui.res.stringResource
import androidx.navigation.NavGraphBuilder
import androidx.navigation.compose.composable
import nz.fuelstride.app.R
import nz.fuelstride.app.navigation.TopLevelDestination
import nz.fuelstride.design.EmptyState

fun NavGraphBuilder.coachGraph() {
    composable(TopLevelDestination.Coach.route) {
        CoachScreen()
    }
}

@Composable
private fun CoachScreen(modifier: Modifier = Modifier) {
    EmptyState(title = stringResource(R.string.tab_coach), modifier = modifier)
}
