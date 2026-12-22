@file:Suppress("MagicNumber", "TooManyFunctions")

package nz.fuelstride.design

import androidx.compose.animation.animateColorAsState
import androidx.compose.animation.core.TweenSpec
import androidx.compose.animation.core.animateDpAsState
import androidx.compose.animation.core.animateFloatAsState
import androidx.compose.foundation.Image
import androidx.compose.foundation.background
import androidx.compose.foundation.border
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
import androidx.compose.foundation.layout.navigationBars
import androidx.compose.foundation.layout.offset
import androidx.compose.foundation.layout.only
import androidx.compose.foundation.layout.padding
import androidx.compose.foundation.layout.safeDrawing
import androidx.compose.foundation.layout.size
import androidx.compose.foundation.layout.statusBars
import androidx.compose.foundation.layout.width
import androidx.compose.foundation.layout.widthIn
import androidx.compose.foundation.layout.windowInsetsPadding
import androidx.compose.foundation.layout.wrapContentHeight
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
import androidx.compose.runtime.mutableStateMapOf
import androidx.compose.runtime.remember
import androidx.compose.ui.Alignment
import androidx.compose.ui.Modifier
import androidx.compose.ui.draw.clip
import androidx.compose.ui.geometry.Rect
import androidx.compose.ui.graphics.Color
import androidx.compose.ui.graphics.ColorFilter
import androidx.compose.ui.graphics.graphicsLayer
import androidx.compose.ui.graphics.vector.ImageVector
import androidx.compose.ui.input.nestedscroll.NestedScrollConnection
import androidx.compose.ui.layout.onGloballyPositioned
import androidx.compose.ui.layout.positionInParent
import androidx.compose.ui.platform.LocalDensity
import androidx.compose.ui.platform.testTag
import androidx.compose.ui.semantics.Role as SemanticsRole
import androidx.compose.ui.semantics.clearAndSetSemantics
import androidx.compose.ui.semantics.contentDescription
import androidx.compose.ui.semantics.heading
import androidx.compose.ui.semantics.semantics
import androidx.compose.ui.semantics.text
import androidx.compose.ui.text.AnnotatedString
import androidx.compose.ui.text.style.TextAlign
import androidx.compose.ui.text.style.TextOverflow
import androidx.compose.ui.unit.Dp
import androidx.compose.ui.unit.IntOffset
import androidx.compose.ui.unit.dp
import androidx.compose.ui.unit.lerp
import androidx.compose.ui.unit.sp
import kotlin.math.roundToInt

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

/** One tab in the version 1 [GlassTabBar] adapter. Prefer [FloatingTabItem] with [FloatingTabBar]. */
@Immutable
public data class TabBarItem(
    public val label: String,
    public val symbol: ImageVector,
    public val selected: Boolean,
    public val onClick: () -> Unit,
    public val energy: Energy
) {
    public constructor(
        label: String,
        symbol: ImageVector,
        selected: Boolean,
        onClick: () -> Unit
    ) : this(label, symbol, selected, onClick, energyForLabel(label))
}

/** The five custom tab glyphs from design/src/glyphs.ts, generated for both platforms. */
public enum class TabGlyph {
    Today,
    Train,
    Fuel,
    Shop,
    Coach
}

/** The outline form of a [TabGlyph] on a 24 grid with 2 unit rounded strokes. */
public fun TabGlyph.outline(): ImageVector = when (this) {
    TabGlyph.Today -> GeneratedGlyphs.TodayOutline
    TabGlyph.Train -> GeneratedGlyphs.TrainOutline
    TabGlyph.Fuel -> GeneratedGlyphs.FuelOutline
    TabGlyph.Shop -> GeneratedGlyphs.ShopOutline
    TabGlyph.Coach -> GeneratedGlyphs.CoachOutline
}

/** The filled form of a [TabGlyph]. */
public fun TabGlyph.filled(): ImageVector = when (this) {
    TabGlyph.Today -> GeneratedGlyphs.TodayFilled
    TabGlyph.Train -> GeneratedGlyphs.TrainFilled
    TabGlyph.Fuel -> GeneratedGlyphs.FuelFilled
    TabGlyph.Shop -> GeneratedGlyphs.ShopFilled
    TabGlyph.Coach -> GeneratedGlyphs.CoachFilled
}

/** The tab's energy colour: Today and Train Stride, Fuel and Shop Fuel, Coach Dusk. */
public fun energyForLabel(label: String): Energy = when (label.trim().lowercase()) {
    "fuel", "shop" -> Energy.Fuel
    "coach" -> Energy.Dusk
    else -> Energy.Stride
}

/** One tab in the floating pill [FloatingTabBar]. */
@Immutable
public data class FloatingTabItem(
    public val label: String,
    public val energy: Energy,
    public val glyph: TabGlyph,
    public val selected: Boolean,
    public val onClick: () -> Unit
)

/**
 * The floating glass pill tab bar (docs/DESIGN_LANGUAGE.md §2 and §7): 64 dp high, inset 16 dp
 * from the screen edges and the navigation inset, fully rounded. The selected tab shows its glyph
 * and label inside a blob filled with that tab's energy colour; the others show the glyph only
 * (each still has its label for TalkBack). The blob slides and stretches between tabs with
 * `bouncy`. On wide screens pass [rail] = true for a floating rail on the leading edge.
 */
@Suppress("LongMethod", "LongParameterList", "CyclomaticComplexMethod")
@Composable
public fun FloatingTabBar(
    items: List<FloatingTabItem>,
    modifier: Modifier = Modifier,
    glassState: GlassState? = LocalGlassState.current,
    rail: Boolean = false,
    inset: Boolean = true
) {
    val colorScheme = MaterialTheme.colorScheme
    val density = LocalDensity.current
    val reduceMotion = LocalReduceMotion.current
    val haptics = rememberFuelstrideHaptics()
    val selectedIndex = items.indexOfFirst { it.selected }.coerceAtLeast(0)
    val selectedEnergy = items.getOrNull(selectedIndex)?.energy ?: Energy.Stride
    val blobColor = colorScheme.energyContainer(selectedEnergy)
    val animatedBlobColor by animateColorAsState(
        targetValue = blobColor,
        animationSpec = if (reduceMotion) {
            TweenSpec(durationMillis = 150)
        } else {
            motionSpec(GeneratedTokens.Motion.effectsDefault)
        },
        label = "tabBlobColour"
    )
    val itemRects = remember { mutableStateMapOf<Int, Rect>() }
    val target = itemRects[selectedIndex]
    val blobLeft by animateDpAsState(
        targetValue = with(density) { (target?.left ?: 0f).toDp() },
        animationSpec = motionSpec(GeneratedTokens.Motion.spatialBouncy),
        label = "tabBlobLeft"
    )
    val blobTop by animateDpAsState(
        targetValue = with(density) { (target?.top ?: 0f).toDp() },
        animationSpec = motionSpec(GeneratedTokens.Motion.spatialBouncy),
        label = "tabBlobTop"
    )
    val blobWidth by animateDpAsState(
        targetValue = with(density) { (target?.width ?: 0f).toDp() },
        animationSpec = motionSpec(GeneratedTokens.Motion.spatialBouncy),
        label = "tabBlobWidth"
    )
    val blobHeight by animateDpAsState(
        targetValue = with(density) { (target?.height ?: 0f).toDp() },
        animationSpec = motionSpec(GeneratedTokens.Motion.spatialBouncy),
        label = "tabBlobHeight"
    )
    val outerModifier = if (inset) {
        if (rail) {
            modifier
                .windowInsetsPadding(WindowInsets.safeDrawing)
                .padding(16.dp)
        } else {
            modifier
                .windowInsetsPadding(WindowInsets.navigationBars.only(WindowInsetsSides.Bottom))
                .padding(start = 16.dp, end = 16.dp, bottom = 16.dp)
        }
    } else {
        modifier
    }
    val barModifier = (
        if (rail) {
            outerModifier.width(RAIL_WIDTH)
        } else {
            outerModifier
                .fillMaxWidth()
                .height(BAR_HEIGHT)
        }
        ).testTag(FLOATING_TAB_BAR_TAG)
    // The rail's corners follow its tabs' own, so the selected blob is never clipped.
    val barShape = if (rail) RoundedCornerShape(RAIL_CORNER) else FuelstrideTokens.fullShape
    GlassSurface(
        modifier = barModifier.border(1.dp, colorScheme.outlineVariant, barShape),
        shape = barShape,
        glassState = glassState
    ) {
        Box(modifier = Modifier.padding(8.dp)) {
            val placed = target
            if (placed != null && !reduceMotion) {
                Box(
                    modifier = Modifier
                        .offset { IntOffset(blobLeft.roundToPx(), blobTop.roundToPx()) }
                        .size(width = blobWidth, height = blobHeight)
                        .clip(FuelstrideTokens.fullShape)
                        .background(animatedBlobColor)
                )
            } else if (placed != null) {
                Box(
                    modifier = Modifier
                        .offset { IntOffset(placed.left.roundToInt(), placed.top.roundToInt()) }
                        .size(
                            width = with(density) { placed.width.toDp() },
                            height = with(density) { placed.height.toDp() }
                        )
                        .clip(FuelstrideTokens.fullShape)
                        .background(animatedBlobColor)
                )
            }
            val layoutModifier = if (rail) {
                Modifier
                    .fillMaxWidth()
                    .wrapContentHeight()
            } else {
                Modifier
                    .fillMaxWidth()
                    .height(BAR_HEIGHT - 16.dp)
            }
            val arrangement = if (rail) {
                Arrangement.spacedBy(4.dp)
            } else {
                Arrangement.SpaceBetween
            }
            val content: @Composable () -> Unit = {
                items.forEachIndexed { index, item ->
                    FloatingTab(
                        item = item,
                        selected = index == selectedIndex,
                        rail = rail,
                        onClick = {
                            haptics.selection()
                            item.onClick()
                        },
                        onPositioned = { rect -> itemRects[index] = rect }
                    )
                }
            }
            if (rail) {
                Column(modifier = layoutModifier, verticalArrangement = arrangement) { content() }
            } else {
                Row(
                    modifier = layoutModifier,
                    horizontalArrangement = arrangement,
                    verticalAlignment = Alignment.CenterVertically
                ) { content() }
            }
        }
    }
}

@Suppress("LongMethod")
@Composable
private fun FloatingTab(
    item: FloatingTabItem,
    selected: Boolean,
    rail: Boolean,
    onClick: () -> Unit,
    onPositioned: (Rect) -> Unit
) {
    val colorScheme = MaterialTheme.colorScheme
    val contentColor = if (selected) {
        colorScheme.energyOnContainer(item.energy)
    } else {
        colorScheme.onSurfaceVariant
    }
    val sizeModifier = if (rail) {
        Modifier
            .fillMaxWidth()
            .height(48.dp)
    } else {
        Modifier
            .height(48.dp)
            .widthIn(min = 48.dp)
    }
    val tabModifier = sizeModifier
        .pressSquash()
        .onGloballyPositioned { coordinates ->
            val offset = coordinates.positionInParent()
            onPositioned(
                Rect(
                    left = offset.x,
                    top = offset.y,
                    right = offset.x + coordinates.size.width,
                    bottom = offset.y + coordinates.size.height
                )
            )
        }
        .selectable(
            selected = selected,
            role = SemanticsRole.Tab,
            onClick = onClick
        )
        .semantics {
            contentDescription = item.label
            text = AnnotatedString(item.label)
        }
        .then(if (selected) Modifier.padding(horizontal = 14.dp) else Modifier)
    if (selected) {
        Row(
            modifier = tabModifier,
            verticalAlignment = Alignment.CenterVertically,
            horizontalArrangement = Arrangement.Center
        ) {
            TabGlyphImage(glyph = item.glyph, filled = true, color = contentColor)
            Spacer(modifier = Modifier.width(8.dp))
            Text(
                text = item.label,
                modifier = Modifier.clearAndSetSemantics {},
                role = TextRole.LabelLarge,
                colorRole = when (item.energy) {
                    Energy.Stride -> Role.OnPrimaryContainer
                    Energy.Fuel -> Role.OnTertiaryContainer
                    Energy.Dusk -> Role.OnSecondaryContainer
                },
                maxLines = 1
            )
        }
    } else {
        Box(modifier = tabModifier, contentAlignment = Alignment.Center) {
            TabGlyphImage(glyph = item.glyph, filled = false, color = contentColor)
        }
    }
}

@Composable
private fun TabGlyphImage(glyph: TabGlyph, filled: Boolean, color: Color) {
    Image(
        imageVector = if (filled) glyph.filled() else glyph.outline(),
        contentDescription = null,
        colorFilter = ColorFilter.tint(color),
        modifier = Modifier.size(24.dp)
    )
}

/**
 * The version 1 glass tab bar, kept as a thin adapter over [FloatingTabBar] so existing callers
 * compile while the app shell moves to the floating pill.
 */
@Composable
public fun GlassTabBar(
    items: List<TabBarItem>,
    modifier: Modifier = Modifier,
    glassState: GlassState? = LocalGlassState.current
) {
    val floating = items.map { item ->
        FloatingTabItem(
            label = item.label,
            energy = item.energy,
            glyph = glyphForLabel(item.label, item.symbol),
            selected = item.selected,
            onClick = item.onClick
        )
    }
    FloatingTabBar(
        items = floating,
        modifier = modifier,
        glassState = glassState,
        inset = false
    )
}

private fun glyphForLabel(label: String, symbol: ImageVector): TabGlyph {
    val bySymbol = when (symbol) {
        FuelstrideSymbols.TabToday -> TabGlyph.Today
        FuelstrideSymbols.TabTrain -> TabGlyph.Train
        FuelstrideSymbols.TabFuel -> TabGlyph.Fuel
        FuelstrideSymbols.TabShop -> TabGlyph.Shop
        FuelstrideSymbols.TabCoach -> TabGlyph.Coach
        else -> null
    }
    return bySymbol ?: when (label.trim().lowercase()) {
        "train" -> TabGlyph.Train
        "fuel" -> TabGlyph.Fuel
        "shop" -> TabGlyph.Shop
        "coach" -> TabGlyph.Coach
        else -> TabGlyph.Today
    }
}

/** Test tag for the floating tab bar root. */
public const val FLOATING_TAB_BAR_TAG: String = "floating-tab-bar"

private val BAR_HEIGHT = 64.dp
private val RAIL_WIDTH = 128.dp
private val RAIL_CORNER = 32.dp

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
