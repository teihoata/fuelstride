package nz.fuelstride.app.feature.fuel

import androidx.compose.runtime.Composable
import androidx.compose.ui.Modifier
import androidx.compose.ui.res.stringResource
import androidx.navigation.NavGraphBuilder
import androidx.navigation.compose.composable
import nz.fuelstride.app.R
import nz.fuelstride.app.navigation.TopLevelDestination
import nz.fuelstride.design.EmptyState

fun NavGraphBuilder.fuelGraph() {
    composable(TopLevelDestination.Fuel.route) {
        FuelScreen()
    }
}

@Composable
private fun FuelScreen(modifier: Modifier = Modifier) {
    EmptyState(title = stringResource(R.string.tab_fuel), modifier = modifier)
}
