package nz.fuelstride.app.navigation

import android.app.Activity
import androidx.compose.foundation.layout.WindowInsets
import androidx.compose.foundation.layout.asPaddingValues
import androidx.compose.foundation.layout.statusBars
import androidx.compose.runtime.Composable
import androidx.compose.runtime.DisposableEffect
import androidx.compose.runtime.SideEffect
import androidx.compose.runtime.mutableStateMapOf
import androidx.compose.runtime.remember
import androidx.compose.runtime.staticCompositionLocalOf
import androidx.compose.ui.platform.LocalView
import androidx.compose.ui.unit.Dp
import androidx.core.view.WindowCompat
import androidx.lifecycle.viewmodel.compose.LocalViewModelStoreOwner
import androidx.navigation.NavBackStackEntry
import nz.fuelstride.design.GlassTopBarDefaults
import nz.fuelstride.design.LocalDarkTheme
import nz.fuelstride.design.chromeInsets

/*
 * The hook for a tab screen that opens with a full-width hero: call [HeroUnderTopBar] while the
 * hero is the top of the screen and pad the hero's content by [heroTopInset].
 */

/** The heroes on screen now, so the shell knows how to draw the top bar over each tab. */
internal class ShellHeroes {
    private val reports = mutableStateMapOf<Any, Pair<String?, Boolean>>()

    fun report(owner: Any, route: String?, scrolled: Boolean) {
        if (reports[owner] != route to scrolled) reports[owner] = route to scrolled
    }

    fun remove(owner: Any) {
        reports.remove(owner)
    }

    /** Whether the hero on [route] has scrolled, or null when that tab shows no hero. */
    fun scrolled(route: String): Boolean? = reports.values
        .filter { it.first == route }
        .takeIf { it.isNotEmpty() }
        ?.any { it.second }
}

/** Null outside the shell, where screens keep their own insets. */
internal val LocalShellHeroes = staticCompositionLocalOf<ShellHeroes?> { null }

/**
 * Says this screen opens with a full-width hero. The shell's top bar is then transparent over it
 * and turns to glass once [scrolled].
 */
@Composable
internal fun HeroUnderTopBar(scrolled: Boolean) {
    val heroes = LocalShellHeroes.current ?: return
    val route = (LocalViewModelStoreOwner.current as? NavBackStackEntry)?.destination?.route
    val owner = remember { Any() }
    SideEffect { heroes.report(owner, route, scrolled) }
    DisposableEffect(owner) { onDispose { heroes.remove(owner) } }
}

/** How far down a hero's content starts: under the status bar and the collapsed top bar. */
@Composable
internal fun heroTopInset(): Dp = if (LocalShellHeroes.current == null) {
    chromeInsets().top
} else {
    WindowInsets.statusBars.asPaddingValues().calculateTopPadding() + GlassTopBarDefaults.collapsedHeight()
}

/** White status bar icons while they sit on an energy field, the theme's otherwise. */
@Composable
internal fun StatusBarIcons(overField: Boolean) {
    val view = LocalView.current
    val dark = LocalDarkTheme.current
    DisposableEffect(view, overField, dark) {
        val window = (view.context as? Activity)?.window
        val controller = window?.let { WindowCompat.getInsetsController(it, view) }
        controller?.isAppearanceLightStatusBars = !overField && !dark
        onDispose { controller?.isAppearanceLightStatusBars = !dark }
    }
}
