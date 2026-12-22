package nz.fuelstride.app.navigation

import androidx.compose.foundation.background
import androidx.compose.foundation.layout.Box
import androidx.compose.foundation.layout.WindowInsets
import androidx.compose.foundation.layout.WindowInsetsSides
import androidx.compose.foundation.layout.fillMaxSize
import androidx.compose.foundation.layout.fillMaxWidth
import androidx.compose.foundation.layout.navigationBarsPadding
import androidx.compose.foundation.layout.only
import androidx.compose.foundation.layout.padding
import androidx.compose.foundation.layout.safeDrawing
import androidx.compose.foundation.layout.windowInsetsPadding
import androidx.compose.material3.MaterialTheme
import androidx.compose.runtime.Composable
import androidx.compose.runtime.CompositionLocalProvider
import androidx.compose.runtime.LaunchedEffect
import androidx.compose.runtime.getValue
import androidx.compose.runtime.mutableIntStateOf
import androidx.compose.runtime.mutableStateOf
import androidx.compose.runtime.remember
import androidx.compose.runtime.setValue
import androidx.compose.ui.Alignment
import androidx.compose.ui.Modifier
import androidx.compose.ui.input.nestedscroll.nestedScroll
import androidx.compose.ui.layout.onSizeChanged
import androidx.compose.ui.platform.LocalDensity
import androidx.compose.ui.platform.testTag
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
import nz.fuelstride.app.feature.settings.SettingsRoutes
import nz.fuelstride.app.feature.settings.parseConnectionCallback
import nz.fuelstride.app.feature.settings.settingsGraph
import nz.fuelstride.app.feature.shop.shopGraph
import nz.fuelstride.app.feature.today.todayGraph
import nz.fuelstride.app.feature.train.trainGraph
import nz.fuelstride.design.ChromeInsets
import nz.fuelstride.design.FuelstrideSymbols
import nz.fuelstride.design.GlassTabBar
import nz.fuelstride.design.GlassTopBar
import nz.fuelstride.design.GlassTopBarDefaults
import nz.fuelstride.design.IconButton
import nz.fuelstride.design.LocalChromeInsets
import nz.fuelstride.design.LocalGlassState
import nz.fuelstride.design.LocalSpacing
import nz.fuelstride.design.TabBarItem
import nz.fuelstride.design.rememberGlassState
import nz.fuelstride.design.rememberGlassTopBarState

/**
 * The app shell: one [NavHost] for the five tabs plus the onboarding and settings graphs, with the
 * glass top bar and tab bar shown only on the tabs. Content fills the screen behind both bars and
 * receives the chrome insets through [LocalChromeInsets].
 */
@Suppress("LongMethod")
@Composable
fun FuelstrideApp(
    navController: NavHostController = rememberNavController(),
    deepLinkUri: String? = null,
    onDeepLinkHandled: () -> Unit = {}
) {
    val backStackEntry by navController.currentBackStackEntryAsState()
    var pendingConnectionCallback by remember { mutableStateOf<String?>(null) }
    LaunchedEffect(deepLinkUri) {
        val uri = deepLinkUri ?: return@LaunchedEffect
        if (parseConnectionCallback(uri) != null) {
            pendingConnectionCallback = uri
            navController.navigate(SettingsRoutes.CONNECTIONS) { launchSingleTop = true }
        }
        onDeepLinkHandled()
    }
    val currentTab = TopLevelDestination.entries.firstOrNull { entry ->
        entry.route == backStackEntry?.destination?.route
    }
    val glassState = rememberGlassState()
    val topBarState = rememberGlassTopBarState()
    val spacing = LocalSpacing.current
    val density = LocalDensity.current
    val fontScale = density.fontScale
    val horizontalMargin = if (fontScale > LARGE_FONT_SCALE) spacing.sm else spacing.lg
    var tabBarHeightPx by remember { mutableIntStateOf(0) }
    val tabBarHeight = with(density) { tabBarHeightPx.toDp() }
    val chromeInsets = if (currentTab != null) {
        ChromeInsets(
            top = GlassTopBarDefaults.expandedTotalHeight(),
            bottom = tabBarHeight
        )
    } else {
        null
    }
    val topBarScrollModifier = if (currentTab != null) {
        Modifier.nestedScroll(topBarState.nestedScrollConnection)
    } else {
        Modifier
    }
    LaunchedEffect(currentTab) {
        topBarState.expand()
    }

    CompositionLocalProvider(
        LocalGlassState provides glassState,
        LocalChromeInsets provides chromeInsets
    ) {
        Box(
            modifier = Modifier
                .fillMaxSize()
                .background(MaterialTheme.colorScheme.surface)
                .then(topBarScrollModifier)
        ) {
            NavHost(
                navController = navController,
                startDestination = TopLevelDestination.Today.route,
                modifier = Modifier.fillMaxSize()
            ) {
                todayGraph()
                trainGraph(navController)
                fuelGraph(navController)
                shopGraph(navController)
                coachGraph(navController)
                onboardingGraph(onFinished = navController::finishOnboarding)
                settingsGraph(
                    navController = navController,
                    connectionCallback = pendingConnectionCallback,
                    onConnectionCallbackConsumed = { pendingConnectionCallback = null }
                )
            }
            if (currentTab != null) {
                GlassTopBar(
                    title = stringResource(currentTab.labelRes),
                    modifier = Modifier
                        .align(Alignment.TopCenter)
                        .testTag("app-top-bar"),
                    state = topBarState,
                    actions = {
                        IconButton(
                            symbol = FuelstrideSymbols.Settings,
                            contentDescription = stringResource(R.string.action_settings),
                            onClick = {
                                navController.navigate(Routes.SETTINGS) {
                                    launchSingleTop = true
                                }
                            }
                        )
                    }
                )
                Box(
                    modifier = Modifier
                        .align(Alignment.BottomCenter)
                        .fillMaxWidth()
                        .testTag("app-tab-bar")
                        .onSizeChanged { tabBarHeightPx = it.height }
                        .windowInsetsPadding(
                            WindowInsets.safeDrawing.only(WindowInsetsSides.Horizontal)
                        )
                        .navigationBarsPadding()
                        .padding(
                            start = horizontalMargin,
                            end = horizontalMargin,
                            top = spacing.sm,
                            bottom = spacing.lg
                        )
                ) {
                    GlassTabBar(
                        modifier = Modifier.fillMaxWidth(),
                        glassState = glassState,
                        items = TopLevelDestination.entries.map { destination ->
                            TabBarItem(
                                label = stringResource(destination.labelRes),
                                symbol = destination.icon,
                                selected = destination == currentTab,
                                onClick = { navController.navigateToTab(destination) }
                            )
                        }
                    )
                }
            }
        }
    }
}

private fun NavHostController.finishOnboarding() {
    navigate(TopLevelDestination.Today.route) {
        popUpTo(Routes.ONBOARDING) { inclusive = true }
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

private const val LARGE_FONT_SCALE: Float = 1.5f
