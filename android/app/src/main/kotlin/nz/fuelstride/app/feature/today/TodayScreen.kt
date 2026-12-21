package nz.fuelstride.app.feature.today

import androidx.compose.runtime.Composable
import androidx.compose.ui.Modifier
import androidx.compose.ui.res.stringResource
import androidx.navigation.NavGraphBuilder
import androidx.navigation.compose.composable
import nz.fuelstride.app.R
import nz.fuelstride.app.navigation.TopLevelDestination
import nz.fuelstride.design.EmptyState

fun NavGraphBuilder.todayGraph() {
    composable(TopLevelDestination.Today.route) {
        TodayScreen()
    }
}

@Composable
private fun TodayScreen(modifier: Modifier = Modifier) {
    EmptyState(title = stringResource(R.string.tab_today), modifier = modifier)
}
