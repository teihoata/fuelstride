package nz.fuelstride.app.feature.settings

import androidx.compose.runtime.Composable
import androidx.compose.ui.Modifier
import androidx.compose.ui.res.stringResource
import androidx.navigation.NavGraphBuilder
import androidx.navigation.compose.composable
import nz.fuelstride.app.R
import nz.fuelstride.app.navigation.Routes
import nz.fuelstride.design.EmptyState

fun NavGraphBuilder.settingsGraph() {
    composable(Routes.SETTINGS) {
        SettingsScreen()
    }
}

@Composable
private fun SettingsScreen(modifier: Modifier = Modifier) {
    EmptyState(title = stringResource(R.string.feature_settings), modifier = modifier)
}
