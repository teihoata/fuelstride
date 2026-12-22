package nz.fuelstride.app.feature.today

import android.app.Activity
import androidx.compose.foundation.layout.Arrangement
import androidx.compose.foundation.layout.Box
import androidx.compose.foundation.layout.BoxScope
import androidx.compose.foundation.layout.BoxWithConstraints
import androidx.compose.foundation.layout.Column
import androidx.compose.foundation.layout.WindowInsets
import androidx.compose.foundation.layout.asPaddingValues
import androidx.compose.foundation.layout.fillMaxSize
import androidx.compose.foundation.layout.fillMaxWidth
import androidx.compose.foundation.layout.padding
import androidx.compose.foundation.layout.statusBars
import androidx.compose.foundation.rememberScrollState
import androidx.compose.foundation.verticalScroll
import androidx.compose.runtime.Composable
import androidx.compose.runtime.DisposableEffect
import androidx.compose.runtime.getValue
import androidx.compose.runtime.remember
import androidx.compose.ui.Alignment
import androidx.compose.ui.Modifier
import androidx.compose.ui.platform.LocalContext
import androidx.compose.ui.platform.LocalView
import androidx.compose.ui.platform.testTag
import androidx.compose.ui.res.stringResource
import androidx.compose.ui.semantics.isTraversalGroup
import androidx.compose.ui.semantics.semantics
import androidx.compose.ui.semantics.traversalIndex
import androidx.compose.ui.unit.Dp
import androidx.compose.ui.unit.dp
import androidx.core.view.WindowCompat
import androidx.lifecycle.ViewModel
import androidx.lifecycle.ViewModelProvider
import androidx.lifecycle.compose.LifecycleResumeEffect
import androidx.lifecycle.compose.collectAsStateWithLifecycle
import androidx.lifecycle.viewmodel.compose.viewModel
import androidx.navigation.NavGraphBuilder
import androidx.navigation.compose.composable
import java.time.LocalDate
import java.time.LocalTime
import nz.fuelstride.app.FuelstrideApplication
import nz.fuelstride.app.R
import nz.fuelstride.app.navigation.TopLevelDestination
import nz.fuelstride.core.repository.LoadErrorKind
import nz.fuelstride.design.AvatarButton
import nz.fuelstride.design.EmptyState
import nz.fuelstride.design.Energy
import nz.fuelstride.design.ErrorState
import nz.fuelstride.design.GlassTopBarDefaults
import nz.fuelstride.design.HeroTopBar
import nz.fuelstride.design.LocalDarkTheme
import nz.fuelstride.design.Screen
import nz.fuelstride.design.StateShape
import nz.fuelstride.design.chromeInsets

internal fun NavGraphBuilder.todayGraph(navigation: TodayNavigation) {
    composable(TopLevelDestination.Today.route) {
        TodayRoute(navigation)
    }
}

@Composable
private fun TodayRoute(navigation: TodayNavigation) {
    val application = LocalContext.current.applicationContext as FuelstrideApplication
    val container = application.container
    val factory = remember(container) {
        object : ViewModelProvider.Factory {
            @Suppress("UNCHECKED_CAST")
            override fun <T : ViewModel> create(modelClass: Class<T>): T {
                val clock = container.clock
                return TodayViewModel(
                    data = container.todayDataSource,
                    zone = clock.zone,
                    today = { LocalDate.now(clock) },
                    hour = { LocalTime.now(clock).hour }
                ) as T
            }
        }
    }
    val viewModel: TodayViewModel = viewModel(factory = factory)
    val state by viewModel.uiState.collectAsStateWithLifecycle()
    LifecycleResumeEffect(viewModel) {
        viewModel.refreshShop()
        onPauseOrDispose {}
    }
    TodayScreen(
        state = state,
        actions = TodayActions(
            onRetry = viewModel::refresh,
            onDone = viewModel::markDone,
            onSkip = viewModel::skipWorkout,
            onDismissNotice = viewModel::dismissNotice,
            onOpenTrain = { navigation.openTab(TopLevelDestination.Train) },
            onOpenFuel = { navigation.openTab(TopLevelDestination.Fuel) },
            onOpenShop = { navigation.openTab(TopLevelDestination.Shop) },
            onOpenSettings = navigation.openSettings
        )
    )
}

/**
 * Today (docs/DESIGN_LANGUAGE.md §9.1): a full-bleed hero on the day's energy field, then tiles.
 * It draws its own top bar, transparent over the hero and glass once content scrolls under it.
 */
@Composable
internal fun TodayScreen(state: TodayUiState, actions: TodayActions, modifier: Modifier = Modifier) {
    val scroll = rememberScrollState()
    val overHero = state is TodayUiState.Content || state == TodayUiState.Loading
    // Without a hero the bar is the ordinary glass one, so the tab still has its title.
    val glass = !overHero || scroll.value > 0
    StatusBarIcons(overField = overHero && !glass)
    Screen(
        modifier = modifier,
        chrome = { TodayTopBar(state, glass, actions.onOpenSettings) }
    ) {
        BoxWithConstraints(
            modifier = Modifier
                .fillMaxSize()
                .semantics { isTraversalGroup = true }
        ) {
            val screenHeight = maxHeight
            when (state) {
                TodayUiState.Loading -> Scrolling(scroll) { TodayLoading(screenHeight) }

                TodayUiState.Empty -> TodayEmpty(onRetry = actions.onRetry)

                is TodayUiState.Error -> TodayError(state = state, onRetry = actions.onRetry)

                is TodayUiState.Content -> {
                    Scrolling(scroll) {
                        TodayContentColumn(state.data, state.isStale, screenHeight, actions)
                    }
                    TodayToasts(state, actions.onDismissNotice)
                }
            }
        }
    }
}

/** White status bar icons while they sit on the energy field, the theme's otherwise. */
@Composable
private fun StatusBarIcons(overField: Boolean) {
    val view = LocalView.current
    val dark = LocalDarkTheme.current
    DisposableEffect(view, overField, dark) {
        val window = (view.context as? Activity)?.window
        val controller = window?.let { WindowCompat.getInsetsController(it, view) }
        controller?.isAppearanceLightStatusBars = !overField && !dark
        onDispose { controller?.isAppearanceLightStatusBars = !dark }
    }
}

@Composable
private fun Scrolling(scroll: androidx.compose.foundation.ScrollState, content: @Composable () -> Unit) {
    Column(
        modifier = Modifier
            .fillMaxSize()
            .testTag(TODAY_SCROLL_TAG)
            .verticalScroll(scroll)
    ) { content() }
}

@Composable
private fun BoxScope.TodayTopBar(state: TodayUiState, glass: Boolean, onOpenSettings: () -> Unit) {
    val initials = (state as? TodayUiState.Content)?.data?.initials
    val settings = stringResource(R.string.action_settings)
    HeroTopBar(
        title = stringResource(R.string.tab_today),
        glass = glass,
        modifier = Modifier
            .align(Alignment.TopCenter)
            .testTag("app-top-bar")
            .semantics {
                isTraversalGroup = true
                traversalIndex = 1f
            }
    ) {
        AvatarButton(
            initials = initials,
            contentDescription = settings,
            onClick = onOpenSettings,
            glass = !glass
        )
    }
}

@Composable
private fun TodayEmpty(onRetry: () -> Unit) {
    val chrome = chromeInsets()
    EmptyState(
        title = "Nothing to show today",
        message = "Connect a health source or generate a training plan to see your day here.",
        actionLabel = "Refresh",
        onAction = onRetry,
        energy = Energy.Stride,
        shape = StateShape.Arc,
        modifier = Modifier.padding(top = topBarClearance(), bottom = chrome.bottom)
    )
}

@Composable
private fun TodayError(state: TodayUiState.Error, onRetry: () -> Unit) {
    val chrome = chromeInsets()
    val offline = state.kind == LoadErrorKind.OFFLINE
    Column(
        modifier = Modifier
            .fillMaxSize()
            .padding(top = topBarClearance(), bottom = chrome.bottom),
        verticalArrangement = Arrangement.Center
    ) {
        ErrorState(
            title = if (offline) "You're offline" else "Could not load your day",
            message = if (offline) {
                "Check your connection and try again."
            } else {
                state.message?.takeIf { it.isNotBlank() } ?: "Something went wrong. Try again."
            },
            onRetry = onRetry,
            energy = Energy.Stride,
            modifier = Modifier.fillMaxWidth()
        )
    }
}

/** The status bar and the top bar under it. */
@Composable
private fun topBarClearance(): Dp =
    WindowInsets.statusBars.asPaddingValues().calculateTopPadding() + GlassTopBarDefaults.collapsedHeight()

/** Test tag for Today's scrolling content. */
internal const val TODAY_SCROLL_TAG: String = "today-scroll"

/** How far the energy tiles overlap the bottom of the hero. */
internal val HERO_OVERLAP: Dp = 24.dp
