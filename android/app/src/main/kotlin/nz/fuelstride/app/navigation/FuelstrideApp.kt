package nz.fuelstride.app.navigation

import androidx.compose.foundation.background
import androidx.compose.foundation.layout.Box
import androidx.compose.foundation.layout.BoxWithConstraints
import androidx.compose.foundation.layout.fillMaxSize
import androidx.compose.foundation.layout.padding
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
import androidx.compose.ui.platform.LocalContext
import androidx.compose.ui.platform.LocalDensity
import androidx.compose.ui.platform.testTag
import androidx.compose.ui.res.stringResource
import androidx.compose.ui.unit.dp
import androidx.lifecycle.compose.collectAsStateWithLifecycle
import androidx.navigation.NavGraph.Companion.findStartDestination
import androidx.navigation.NavHostController
import androidx.navigation.compose.NavHost
import androidx.navigation.compose.currentBackStackEntryAsState
import androidx.navigation.compose.rememberNavController
import nz.fuelstride.app.FuelstrideApplication
import nz.fuelstride.app.R
import nz.fuelstride.app.feature.coach.CoachSignals
import nz.fuelstride.app.feature.coach.coachGraph
import nz.fuelstride.app.feature.fuel.FuelRoutes
import nz.fuelstride.app.feature.fuel.fuelGraph
import nz.fuelstride.app.feature.goal.goalGraph
import nz.fuelstride.app.feature.onboarding.onboardingGraph
import nz.fuelstride.app.feature.review.weeklyReviewGraph
import nz.fuelstride.app.feature.settings.SettingsRoutes
import nz.fuelstride.app.feature.settings.parseConnectionCallback
import nz.fuelstride.app.feature.settings.settingsGraph
import nz.fuelstride.app.feature.shop.shopGraph
import nz.fuelstride.app.feature.today.TodayNavigation
import nz.fuelstride.app.feature.today.todayGraph
import nz.fuelstride.app.feature.train.trainGraph
import nz.fuelstride.design.AvatarButton
import nz.fuelstride.design.ChromeInsets
import nz.fuelstride.design.FloatingTabBar
import nz.fuelstride.design.FloatingTabItem
import nz.fuelstride.design.FuelstrideSymbols
import nz.fuelstride.design.GlassTopBar
import nz.fuelstride.design.GlassTopBarDefaults
import nz.fuelstride.design.GlassTopBarState
import nz.fuelstride.design.HeroTopBar
import nz.fuelstride.design.IconButton
import nz.fuelstride.design.LocalChromeInsets
import nz.fuelstride.design.LocalGlassState
import nz.fuelstride.design.rememberGlassState
import nz.fuelstride.design.rememberGlassTopBarState

/**
 * The app shell: one [NavHost] for the five tabs plus the onboarding and settings graphs, with the
 * glass top bar and tab bar shown only on the tabs. Content fills the screen behind both bars and
 * receives the chrome insets through [LocalChromeInsets].
 */
@Suppress("LongMethod", "CyclomaticComplexMethod")
@Composable
fun FuelstrideApp(
    navController: NavHostController = rememberNavController(),
    deepLinkUri: String? = null,
    onDeepLinkHandled: () -> Unit = {}
) {
    val backStackEntry by navController.currentBackStackEntryAsState()
    val onboardingCompleted = rememberOnboardingCompleted()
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
    val density = LocalDensity.current
    var tabBarHeightPx by remember { mutableIntStateOf(0) }
    val tabBarHeight = with(density) { tabBarHeightPx.toDp() }
    val shellTopBar = currentTab != null && !currentTab.ownsTopBar
    val heroes = remember { ShellHeroes() }
    val heroScrolled = currentTab?.let { heroes.scrolled(it.route) }
    val topBarScrollModifier = if (shellTopBar) {
        Modifier.nestedScroll(topBarState.nestedScrollConnection)
    } else {
        Modifier
    }
    LaunchedEffect(currentTab) {
        topBarState.expand()
    }
    val openSettings = { navController.navigate(Routes.SETTINGS) { launchSingleTop = true } }

    // Waits for the first back stack entry: the graph is not set before it.
    SessionEndedEffect(navController, ready = backStackEntry != null)

    StatusBarIcons(overField = heroScrolled == false)

    BoxWithConstraints(modifier = Modifier.fillMaxSize()) {
        val rail = maxWidth >= WIDE_SCREEN
        val chromeInsets = if (currentTab != null) {
            ChromeInsets(
                top = GlassTopBarDefaults.expandedTotalHeight(),
                bottom = if (rail) 0.dp else tabBarHeight
            )
        } else {
            null
        }
        val railInset = if (rail && currentTab != null) RAIL_INSET else 0.dp

        CompositionLocalProvider(
            LocalGlassState provides glassState,
            LocalChromeInsets provides chromeInsets,
            LocalShellHeroes provides heroes
        ) {
            Box(
                modifier = Modifier
                    .fillMaxSize()
                    .background(MaterialTheme.colorScheme.surface)
                    .then(topBarScrollModifier)
            ) {
                NavHost(
                    navController = navController,
                    startDestination = if (onboardingCompleted) {
                        TopLevelDestination.Today.route
                    } else {
                        Routes.ONBOARDING
                    },
                    modifier = Modifier
                        .fillMaxSize()
                        .padding(start = railInset)
                ) {
                    todayGraph(
                        TodayNavigation(
                            openTab = navController::navigateToTab,
                            openSettings = openSettings,
                            openReview = {
                                navController.navigate(Routes.WEEKLY_REVIEW) { launchSingleTop = true }
                            }
                        )
                    )
                    trainGraph(navController)
                    fuelGraph(navController)
                    shopGraph(navController)
                    coachGraph(navController)
                    goalGraph(navController) { navController.navigateToTab(TopLevelDestination.Train) }
                    weeklyReviewGraph(
                        onBack = { navController.popBackStack() },
                        onPlanMeals = {
                            navController.navigate(FuelRoutes.GENERATE) { launchSingleTop = true }
                        },
                        onAskCoach = { message ->
                            CoachSignals.draft.value = message
                            navController.popBackStack()
                            navController.navigateToTab(TopLevelDestination.Coach)
                        }
                    )
                    onboardingGraph(onFinished = navController::finishOnboarding)
                    settingsGraph(
                        navController = navController,
                        connectionCallback = pendingConnectionCallback,
                        onConnectionCallbackConsumed = { pendingConnectionCallback = null }
                    )
                }
                if (shellTopBar) {
                    ShellBar(
                        tab = checkNotNull(currentTab),
                        heroScrolled = heroScrolled,
                        state = topBarState,
                        onOpenSettings = openSettings,
                        modifier = Modifier
                            .align(Alignment.TopCenter)
                            .padding(start = railInset)
                    )
                }
                if (currentTab != null) {
                    ShellTabBar(
                        currentTab = currentTab,
                        rail = rail,
                        onSelect = navController::navigateToTab,
                        modifier = Modifier
                            .align(if (rail) Alignment.CenterStart else Alignment.BottomCenter)
                            .onSizeChanged { tabBarHeightPx = it.height }
                    )
                }
            }
        }
    }
}

/** When the session ends, every screen would only fail, so go back to sign in. */
@Composable
private fun SessionEndedEffect(navController: NavHostController, ready: Boolean) {
    val context = LocalContext.current
    val container = remember(context) { (context.applicationContext as? FuelstrideApplication)?.container } ?: return
    val ended by container.sessionEnded.collectAsStateWithLifecycle(initialValue = false)
    LaunchedEffect(ended, ready) {
        if (!ended || !ready) return@LaunchedEffect
        if (!container.onboardingDependencies.progressRepository.returnToSignIn()) return@LaunchedEffect
        // Already in onboarding: the saved step moves it to sign in.
        if (navController.currentDestination?.route != Routes.ONBOARDING) {
            navController.navigate(Routes.ONBOARDING) {
                popUpTo(navController.graph.id) { inclusive = true }
                launchSingleTop = true
            }
        }
    }
}

@Composable
private fun rememberOnboardingCompleted(): Boolean {
    val context = LocalContext.current
    return remember(context) {
        val application = context.applicationContext as? FuelstrideApplication
        application?.container?.onboardingDependencies?.progressRepository?.progress?.value?.completed ?: true
    }
}

@Composable
private fun ShellBar(
    tab: TopLevelDestination,
    heroScrolled: Boolean?,
    state: GlassTopBarState,
    onOpenSettings: () -> Unit,
    modifier: Modifier = Modifier
) {
    if (heroScrolled == null) {
        ShellTopBar(tab, state, onOpenSettings, modifier)
    } else {
        ShellHeroBar(tab, heroScrolled, onOpenSettings, modifier)
    }
}

@Composable
private fun ShellTopBar(
    tab: TopLevelDestination,
    state: GlassTopBarState,
    onOpenSettings: () -> Unit,
    modifier: Modifier = Modifier
) {
    GlassTopBar(
        title = stringResource(tab.labelRes),
        modifier = modifier.testTag("app-top-bar"),
        state = state,
        actions = {
            IconButton(
                symbol = FuelstrideSymbols.Settings,
                contentDescription = stringResource(R.string.action_settings),
                onClick = onOpenSettings
            )
        }
    )
}

/** Over a full-width hero: clear until it scrolls, then glass with the tab's title. */
@Composable
private fun ShellHeroBar(
    tab: TopLevelDestination,
    scrolled: Boolean,
    onOpenSettings: () -> Unit,
    modifier: Modifier = Modifier
) {
    HeroTopBar(
        title = stringResource(tab.labelRes),
        glass = scrolled,
        modifier = modifier.testTag("app-top-bar")
    ) {
        AvatarButton(
            initials = null,
            contentDescription = stringResource(R.string.action_settings),
            onClick = onOpenSettings,
            glass = !scrolled
        )
    }
}

/** The floating glass pill, or a rail on the leading edge of a wide screen. */
@Composable
private fun ShellTabBar(
    currentTab: TopLevelDestination,
    rail: Boolean,
    onSelect: (TopLevelDestination) -> Unit,
    modifier: Modifier = Modifier
) {
    val items = TopLevelDestination.entries.map { destination ->
        FloatingTabItem(
            label = stringResource(destination.labelRes),
            energy = destination.energy,
            glyph = destination.glyph,
            selected = destination == currentTab,
            onClick = { onSelect(destination) }
        )
    }
    Box(modifier = modifier.testTag("app-tab-bar")) {
        FloatingTabBar(items = items, rail = rail)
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

/** From this width the tab bar is a rail on the leading edge. */
private val WIDE_SCREEN = 600.dp

/** The room the rail takes: its width and the 16 dp inset on each side. */
private val RAIL_INSET = 160.dp
