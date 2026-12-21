package nz.fuelstride.app.navigation

import androidx.compose.foundation.layout.padding
import androidx.compose.material.icons.Icons
import androidx.compose.material.icons.filled.Settings
import androidx.compose.material3.ExperimentalMaterial3Api
import androidx.compose.material3.Icon
import androidx.compose.material3.IconButton
import androidx.compose.material3.NavigationBar
import androidx.compose.material3.NavigationBarItem
import androidx.compose.material3.Scaffold
import androidx.compose.material3.Text
import androidx.compose.material3.TopAppBar
import androidx.compose.runtime.Composable
import androidx.compose.runtime.getValue
import androidx.compose.ui.Modifier
import androidx.compose.ui.res.stringResource
import androidx.navigation.NavGraph.Companion.findStartDestination
import androidx.navigation.NavHostController
import androidx.navigation.compose.NavHost
import androidx.navigation.compose.currentBackStackEntryAsState
import androidx.navigation.compose.rememberNavController
import nz.fuelstride.app.R
import nz.fuelstride.app.feature.coach.coachGraph
import nz.fuelstride.app.feature.fuel.fuelGraph
import nz.fuelstride.app.feature.onboarding.onboardingGraph
import nz.fuelstride.app.feature.settings.settingsGraph
import nz.fuelstride.app.feature.shop.shopGraph
import nz.fuelstride.app.feature.today.todayGraph
import nz.fuelstride.app.feature.train.trainGraph

/**
 * The app shell: one [NavHost] for the five tabs plus the onboarding and settings graphs, with the
 * navigation bar shown only on the tabs.
 */
@OptIn(ExperimentalMaterial3Api::class)
@Composable
fun FuelstrideApp(navController: NavHostController = rememberNavController()) {
    val backStackEntry by navController.currentBackStackEntryAsState()
    val currentTab = TopLevelDestination.entries.firstOrNull { entry ->
        entry.route == backStackEntry?.destination?.route
    }

    Scaffold(
        topBar = {
            if (currentTab != null) {
                TopAppBar(
                    title = { Text(stringResource(currentTab.labelRes)) },
                    actions = {
                        IconButton(
                            onClick = {
                                navController.navigate(Routes.SETTINGS) {
                                    launchSingleTop = true
                                }
                            }
                        ) {
                            Icon(
                                imageVector = Icons.Filled.Settings,
                                contentDescription = stringResource(R.string.action_settings)
                            )
                        }
                    }
                )
            }
        },
        bottomBar = {
            if (currentTab != null) {
                NavigationBar {
                    TopLevelDestination.entries.forEach { destination ->
                        NavigationBarItem(
                            selected = destination == currentTab,
                            onClick = { navController.navigateToTab(destination) },
                            icon = { Icon(imageVector = destination.icon, contentDescription = null) },
                            label = { Text(stringResource(destination.labelRes)) }
                        )
                    }
                }
            }
        }
    ) { innerPadding ->
        NavHost(
            navController = navController,
            startDestination = TopLevelDestination.Today.route,
            modifier = Modifier.padding(innerPadding)
        ) {
            todayGraph()
            trainGraph()
            fuelGraph()
            shopGraph()
            coachGraph()
            onboardingGraph(
                onFinished = {
                    navController.navigate(TopLevelDestination.Today.route) {
                        popUpTo(Routes.ONBOARDING) { inclusive = true }
                    }
                }
            )
            settingsGraph()
        }
    }
}

private fun NavHostController.navigateToTab(destination: TopLevelDestination) {
    navigate(destination.route) {
        popUpTo(graph.findStartDestination().id) {
            saveState = true
        }
        launchSingleTop = true
        restoreState = true
    }
}
