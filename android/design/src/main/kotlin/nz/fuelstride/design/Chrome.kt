package nz.fuelstride.design

import androidx.compose.animation.core.animateFloatAsState
import androidx.compose.foundation.background
import androidx.compose.foundation.layout.Arrangement
import androidx.compose.foundation.layout.Box
import androidx.compose.foundation.layout.Column
import androidx.compose.foundation.layout.Row
import androidx.compose.foundation.layout.RowScope
import androidx.compose.foundation.layout.Spacer
import androidx.compose.foundation.layout.WindowInsets
import androidx.compose.foundation.layout.WindowInsetsSides
import androidx.compose.foundation.layout.fillMaxWidth
import androidx.compose.foundation.layout.height
import androidx.compose.foundation.layout.heightIn
import androidx.compose.foundation.layout.only
import androidx.compose.foundation.layout.padding
import androidx.compose.foundation.layout.safeDrawing
import androidx.compose.foundation.layout.statusBars
import androidx.compose.foundation.layout.width
import androidx.compose.foundation.layout.windowInsetsPadding
import androidx.compose.foundation.selection.selectable
import androidx.compose.foundation.shape.RoundedCornerShape
import androidx.compose.material3.ExperimentalMaterial3Api
import androidx.compose.material3.MaterialTheme
import androidx.compose.material3.Text as M3Text
import androidx.compose.material3.TopAppBarDefaults
import androidx.compose.material3.TopAppBarScrollBehavior
import androidx.compose.material3.TopAppBarState
import androidx.compose.material3.rememberTopAppBarState
import androidx.compose.runtime.Composable
import androidx.compose.runtime.Immutable
import androidx.compose.runtime.ProvidableCompositionLocal
import androidx.compose.runtime.SideEffect
import androidx.compose.runtime.Stable
import androidx.compose.runtime.compositionLocalOf
import androidx.compose.runtime.getValue
import androidx.compose.runtime.remember
import androidx.compose.ui.Alignment
import androidx.compose.ui.Modifier
import androidx.compose.ui.draw.clip
import androidx.compose.ui.graphics.graphicsLayer
import androidx.compose.ui.graphics.vector.ImageVector
import androidx.compose.ui.input.nestedscroll.NestedScrollConnection
import androidx.compose.ui.platform.LocalDensity
import androidx.compose.ui.semantics.Role as SemanticsRole
import androidx.compose.ui.semantics.heading
import androidx.compose.ui.semantics.semantics
import androidx.compose.ui.text.style.TextAlign
import androidx.compose.ui.text.style.TextOverflow
import androidx.compose.ui.unit.Dp
import androidx.compose.ui.unit.dp
import androidx.compose.ui.unit.lerp
import androidx.compose.ui.unit.sp

/**
 * The space reserved above and below scrolling content for the glass chrome.
 *
 * The app shell provides this to tab screens; null means the screen is outside the shell's glass
 * chrome (onboarding, settings, pushed routes) and handles safe drawing itself.
 */
@Immutable
public data class ChromeInsets(public val top: Dp = 0.dp, public val bottom: Dp = 0.dp) {
    public companion object {
        /** No shell chrome. */
        public val None: ChromeInsets = ChromeInsets()
    }
}

/** The shell chrome insets, or null when no glass chrome is overlaid on the screen. */
public val LocalChromeInsets: ProvidableCompositionLocal<ChromeInsets?> = compositionLocalOf { null }

/** The shell chrome insets for this screen, or [ChromeInsets.None] outside the shell. */
@Composable
public fun chromeInsets(): ChromeInsets = LocalChromeInsets.current ?: ChromeInsets.None

/** One tab in a [GlassTabBar]. */
@Immutable
public data class TabBarItem(
    public val label: String,
    public val symbol: ImageVector,
    public val selected: Boolean,
    public val onClick: () -> Unit
)

/**
 * The glass bottom tab bar (docs/DESIGN_LANGUAGE.md §2 and §7). Five tabs with the selected tab
 * marked by the Material 3 `secondaryContainer` indicator; labels stay visible at every font scale.
 */
@Composable
public fun GlassTabBar(
    items: List<TabBarItem>,
    modifier: Modifier = Modifier,
    glassState: GlassState? = LocalGlassState.current
) {
    val spacing = LocalSpacing.current
    GlassSurface(
        modifier = modifier,
        shape = FuelstrideTokens.cardShape,
        glassState = glassState
    ) {
        Row(
            modifier = Modifier
                .fillMaxWidth()
                .padding(horizontal = spacing.xs, vertical = spacing.xs),
            verticalAlignment = Alignment.CenterVertically
        ) {
            items.forEach { item ->
                GlassTabBarItem(
                    item = item,
                    modifier = Modifier.weight(1f)
                )
            }
        }
    }
}

@Suppress("LongMethod")
@Composable
private fun GlassTabBarItem(item: TabBarItem, modifier: Modifier = Modifier) {
    val spacing = LocalSpacing.current
    val haptics = rememberFuelstrideHaptics()
    val colorScheme = MaterialTheme.colorScheme
    val indicatorScale by animateFloatAsState(
        targetValue = if (item.selected) 1f else 0f,
        animationSpec = motionSpec(GeneratedTokens.Motion.spatialFast),
        label = "tabIndicator"
    )
    val iconRole = if (item.selected) Role.OnSecondaryContainer else Role.OnSurfaceVariant
    val labelRole = if (item.selected) Role.OnSurface else Role.OnSurfaceVariant
    Column(
        modifier = modifier
            .heightIn(min = spacing.xxxl)
            .selectable(
                selected = item.selected,
                onClick = {
                    haptics.selection()
                    item.onClick()
                },
                role = SemanticsRole.Tab
            )
            .semantics(mergeDescendants = true) {}
            .padding(vertical = spacing.xs),
        horizontalAlignment = Alignment.CenterHorizontally,
        verticalArrangement = Arrangement.Center
    ) {
        Box(
            modifier = Modifier
                .width(spacing.xxxl + spacing.sm)
                .height(spacing.xxl),
            contentAlignment = Alignment.Center
        ) {
            Box(
                modifier = Modifier
                    .matchParentSize()
                    .graphicsLayer {
                        scaleX = indicatorScale
                        scaleY = indicatorScale
                        alpha = indicatorScale
                    }
                    .clip(FuelstrideTokens.fullShape)
                    .background(colorScheme.colorFor(Role.SecondaryContainer))
            )
            Icon(
                symbol = item.symbol,
                contentDescription = null,
                tintRole = iconRole
            )
        }
        Spacer(modifier = Modifier.height(spacing.xs))
        Text(
            text = item.label,
            role = TextRole.LabelMedium,
            colorRole = labelRole,
            textAlign = TextAlign.Center,
            maxLines = 2
        )
    }
}

/** Default heights for [GlassTopBar], derived from the type and spacing tokens. */
public object GlassTopBarDefaults {
    /** The height of the collapsed toolbar, excluding the status bar. */
    @Composable
    public fun collapsedHeight(): Dp = topBarHeights().collapsed

    /** The height of the expanded toolbar, excluding the status bar. */
    @Composable
    public fun expandedHeight(): Dp = topBarHeights().expanded

    /** The height of the expanded bar including the status bar inset. */
    @Composable
    public fun expandedTotalHeight(): Dp {
        val density = LocalDensity.current
        val statusBar = WindowInsets.statusBars.getTop(density)
        return with(density) { statusBar.toDp() } + expandedHeight()
    }
}

private data class TopBarHeights(val expanded: Dp, val collapsed: Dp)

@Composable
private fun topBarHeights(): TopBarHeights {
    val spacing = LocalSpacing.current
    val density = LocalDensity.current
    val largeLine = with(density) { MaterialTheme.typography.headlineMedium.lineHeight.toDp() }
    val smallLine = with(density) { MaterialTheme.typography.titleLarge.lineHeight.toDp() }
    val collapsed = maxOf(spacing.xxxl + spacing.lg, smallLine + spacing.lg)
    val expanded = collapsed + largeLine + spacing.md
    return TopBarHeights(expanded = expanded, collapsed = collapsed)
}

/** The scroll state for [GlassTopBar], shared with the content's nested scroll. */
@OptIn(ExperimentalMaterial3Api::class)
@Stable
public class GlassTopBarState internal constructor(
    internal val appBarState: TopAppBarState,
    internal val scrollBehavior: TopAppBarScrollBehavior
) {
    /** 0 when expanded, 1 when collapsed. */
    public val collapsedFraction: Float
        get() = appBarState.collapsedFraction.coerceIn(0f, 1f)

    /** Attach this to the ancestor of the scrolling content. */
    public val nestedScrollConnection: NestedScrollConnection
        get() = scrollBehavior.nestedScrollConnection

    /** Snap the bar back to its expanded state. */
    public fun expand() {
        appBarState.heightOffset = 0f
    }
}

/** Remembers the collapsible large-title state for [GlassTopBar]. */
@OptIn(ExperimentalMaterial3Api::class)
@Composable
public fun rememberGlassTopBarState(): GlassTopBarState {
    val heights = topBarHeights()
    val density = LocalDensity.current
    val limitPx = with(density) { (heights.expanded - heights.collapsed).toPx() }
    val appBarState = rememberTopAppBarState(
        initialHeightOffsetLimit = -limitPx,
        initialHeightOffset = 0f,
        initialContentOffset = 0f
    )
    SideEffect {
        val limit = -limitPx
        if (appBarState.heightOffsetLimit != limit) {
            appBarState.heightOffsetLimit = limit
            appBarState.heightOffset = appBarState.heightOffset.coerceIn(limit, 0f)
        }
    }
    val scrollBehavior = TopAppBarDefaults.exitUntilCollapsedScrollBehavior(
        state = appBarState,
        snapAnimationSpec = motionSpec<Float>(GeneratedTokens.Motion.spatialDefault)
    )
    return remember(appBarState, scrollBehavior) { GlassTopBarState(appBarState, scrollBehavior) }
}

/**
 * The glass top bar with a large title that collapses to a medium bar as the content scrolls
 * (docs/DESIGN_LANGUAGE.md §2 and §7). Place [GlassTopBarState.nestedScrollConnection] on an
 * ancestor of the scrolling content.
 */
@Suppress("LongMethod")
@Composable
public fun GlassTopBar(
    title: String,
    modifier: Modifier = Modifier,
    state: GlassTopBarState = rememberGlassTopBarState(),
    actions: @Composable RowScope.() -> Unit = {}
) {
    val spacing = LocalSpacing.current
    val heights = topBarHeights()
    val fraction = state.collapsedFraction
    val toolbarHeight = lerp(heights.expanded, heights.collapsed, fraction)
    val colorScheme = MaterialTheme.colorScheme
    val largeStyle = TextRole.HeadlineMedium.style(MaterialTheme.typography)
    val smallStyle = TextRole.TitleLarge.style(MaterialTheme.typography)
    val titleStyle = largeStyle.copy(
        fontSize = lerpFloat(largeStyle.fontSize.value, smallStyle.fontSize.value, fraction).sp,
        lineHeight = lerpFloat(largeStyle.lineHeight.value, smallStyle.lineHeight.value, fraction).sp
    )
    val smallLine = with(LocalDensity.current) { smallStyle.lineHeight.toDp() }
    val collapsedBottomPadding = ((heights.collapsed - smallLine) / 2).coerceAtLeast(spacing.xs)
    val titleBottomPadding = lerp(spacing.md, collapsedBottomPadding, fraction)
    val barShape = RoundedCornerShape(
        bottomStart = GeneratedTokens.Shape.lg.dp,
        bottomEnd = GeneratedTokens.Shape.lg.dp
    )
    GlassSurface(
        modifier = modifier.fillMaxWidth(),
        shape = barShape,
        glassState = LocalGlassState.current
    ) {
        Box(
            modifier = Modifier
                .fillMaxWidth()
                .windowInsetsPadding(WindowInsets.statusBars.only(WindowInsetsSides.Top))
                .windowInsetsPadding(WindowInsets.safeDrawing.only(WindowInsetsSides.Horizontal))
        ) {
            Box(
                modifier = Modifier
                    .fillMaxWidth()
                    .height(toolbarHeight)
            ) {
                Row(
                    modifier = Modifier
                        .align(Alignment.TopEnd)
                        .height(heights.collapsed)
                        .padding(end = spacing.xs),
                    verticalAlignment = Alignment.CenterVertically,
                    content = actions
                )
                M3Text(
                    text = title,
                    modifier = Modifier
                        .align(Alignment.BottomStart)
                        .padding(
                            start = spacing.lg,
                            end = spacing.xxxl + spacing.lg,
                            bottom = titleBottomPadding
                        )
                        .semantics { heading() },
                    color = colorScheme.colorFor(Role.OnSurface),
                    style = titleStyle,
                    maxLines = 1,
                    overflow = TextOverflow.Ellipsis
                )
            }
        }
    }
}

private fun lerpFloat(start: Float, stop: Float, fraction: Float): Float = start + (stop - start) * fraction
