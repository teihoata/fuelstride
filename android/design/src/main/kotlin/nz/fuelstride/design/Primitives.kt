package nz.fuelstride.design

import androidx.compose.foundation.background
import androidx.compose.foundation.layout.Box
import androidx.compose.foundation.layout.BoxScope
import androidx.compose.foundation.layout.WindowInsets
import androidx.compose.foundation.layout.WindowInsetsSides
import androidx.compose.foundation.layout.fillMaxSize
import androidx.compose.foundation.layout.only
import androidx.compose.foundation.layout.safeDrawing
import androidx.compose.foundation.layout.size
import androidx.compose.foundation.layout.windowInsetsPadding
import androidx.compose.material3.HorizontalDivider
import androidx.compose.material3.Icon as M3Icon
import androidx.compose.material3.MaterialTheme
import androidx.compose.material3.Surface as M3Surface
import androidx.compose.material3.Text as M3Text
import androidx.compose.runtime.Composable
import androidx.compose.runtime.CompositionLocalProvider
import androidx.compose.ui.Modifier
import androidx.compose.ui.graphics.Shape
import androidx.compose.ui.graphics.vector.ImageVector
import androidx.compose.ui.platform.LocalDensity
import androidx.compose.ui.semantics.contentDescription
import androidx.compose.ui.semantics.semantics
import androidx.compose.ui.text.TextStyle
import androidx.compose.ui.text.style.TextAlign
import androidx.compose.ui.text.style.TextDecoration
import androidx.compose.ui.text.style.TextOverflow
import androidx.compose.ui.unit.Density
import androidx.compose.ui.unit.Dp
import androidx.compose.ui.unit.dp
import java.util.Locale

/**
 * The screen base: opaque `surface` background, content marked as the glass backdrop, and an
 * optional chrome overlay (top bar, navigation bar, floating cluster) above it.
 *
 * Inside the app shell's glass chrome (when [LocalChromeInsets] is set) the content fills the
 * screen behind the bars and applies only horizontal safe drawing insets; the screen adds the
 * shell's top and bottom insets to its scrolling content. Outside the shell it applies all safe
 * drawing insets itself.
 */
@Composable
public fun Screen(
    modifier: Modifier = Modifier,
    glassState: GlassState? = LocalGlassState.current,
    chrome: @Composable BoxScope.() -> Unit = {},
    content: @Composable BoxScope.() -> Unit
) {
    val state = glassState ?: rememberGlassState()
    val insetsModifier = if (LocalChromeInsets.current != null) {
        Modifier.windowInsetsPadding(WindowInsets.safeDrawing.only(WindowInsetsSides.Horizontal))
    } else {
        Modifier.windowInsetsPadding(WindowInsets.safeDrawing)
    }
    CompositionLocalProvider(LocalGlassState provides state) {
        Box(
            modifier = modifier
                .fillMaxSize()
                .background(MaterialTheme.colorScheme.surface)
        ) {
            Box(
                modifier = Modifier
                    .fillMaxSize()
                    .glassSource(state)
                    .then(insetsModifier)
            ) {
                content()
            }
            Box(
                modifier = Modifier
                    .fillMaxSize()
                    .then(insetsModifier),
                content = chrome
            )
        }
    }
}

/** Tonal levels for content surfaces (docs/DESIGN_LANGUAGE.md §2). */
public enum class SurfaceLevel {
    Base,
    Lowest,
    Low,
    Container,
    High,
    Highest
}

private fun SurfaceLevel.role(): Role = when (this) {
    SurfaceLevel.Base -> Role.Surface
    SurfaceLevel.Lowest -> Role.SurfaceContainerLowest
    SurfaceLevel.Low -> Role.SurfaceContainerLow
    SurfaceLevel.Container -> Role.SurfaceContainer
    SurfaceLevel.High -> Role.SurfaceContainerHigh
    SurfaceLevel.Highest -> Role.SurfaceContainerHighest
}

/**
 * An opaque tonal Material 3 surface. Elevation between content levels is expressed by tone,
 * never by drop shadow.
 */
@Composable
public fun Surface(
    modifier: Modifier = Modifier,
    tonalLevel: SurfaceLevel = SurfaceLevel.Container,
    shape: Shape = FuelstrideTokens.cardShape,
    onClick: (() -> Unit)? = null,
    content: @Composable () -> Unit
) {
    val colorScheme = MaterialTheme.colorScheme
    val containerColor = colorScheme.colorFor(tonalLevel.role())
    val contentColor = colorScheme.onSurface
    if (onClick != null) {
        M3Surface(
            onClick = onClick,
            modifier = modifier,
            shape = shape,
            color = containerColor,
            contentColor = contentColor,
            tonalElevation = 0.dp,
            shadowElevation = 0.dp,
            content = content
        )
    } else {
        M3Surface(
            modifier = modifier,
            shape = shape,
            color = containerColor,
            contentColor = contentColor,
            tonalElevation = 0.dp,
            shadowElevation = 0.dp,
            content = content
        )
    }
}

/**
 * Themed text using a Material 3 scale role. Colours are role names only.
 */
@Suppress("LongParameterList")
@Composable
public fun Text(
    text: String,
    modifier: Modifier = Modifier,
    role: TextRole = TextRole.BodyMedium,
    colorRole: Role = Role.OnSurface,
    textAlign: TextAlign? = null,
    maxLines: Int = Int.MAX_VALUE,
    overflow: TextOverflow = TextOverflow.Clip,
    tabularNumbers: Boolean = false,
    textDecoration: TextDecoration? = null
) {
    val baseStyle = role.style(MaterialTheme.typography)
    val merged = if (tabularNumbers) {
        baseStyle.merge(TextStyle(fontFeatureSettings = TABULAR_FIGURES))
    } else {
        baseStyle
    }
    val style = if (textDecoration != null) {
        merged.merge(TextStyle(textDecoration = textDecoration))
    } else {
        merged
    }
    val shown = if (role == TextRole.Eyebrow) text.uppercase(Locale.ROOT) else text
    val content: @Composable () -> Unit = {
        M3Text(
            text = shown,
            modifier = modifier,
            color = MaterialTheme.colorScheme.colorFor(colorRole),
            style = style,
            textAlign = textAlign,
            maxLines = maxLines,
            overflow = overflow
        )
    }
    if (role == TextRole.Hero || role == TextRole.Statement) {
        val density = LocalDensity.current
        CompositionLocalProvider(
            LocalDensity provides Density(density.density, minOf(density.fontScale, MAX_HERO_FONT_SCALE)),
            content = content
        )
    } else {
        content()
    }
}

/** A Material Symbols icon from the shared mapping. */
@Composable
public fun Icon(
    symbol: ImageVector,
    contentDescription: String?,
    modifier: Modifier = Modifier,
    tintRole: Role = Role.OnSurfaceVariant,
    size: Dp = 24.dp
) {
    M3Icon(
        imageVector = symbol,
        contentDescription = contentDescription,
        modifier = modifier.size(size),
        tint = MaterialTheme.colorScheme.colorFor(tintRole)
    )
}

/** A thin tonal divider. */
@Composable
public fun Divider(modifier: Modifier = Modifier, role: Role = Role.OutlineVariant) {
    HorizontalDivider(
        modifier = modifier.semantics { contentDescription = "Divider" },
        thickness = 1.dp,
        color = MaterialTheme.colorScheme.colorFor(role)
    )
}

/** A loading placeholder shape. */
@Composable
public fun Skeleton(
    modifier: Modifier = Modifier,
    shape: Shape = FuelstrideTokens.fieldShape,
    role: Role = Role.SurfaceContainerHighest,
    contentDescription: String = "Loading"
) {
    Box(
        modifier = modifier
            .background(MaterialTheme.colorScheme.colorFor(role), shape)
            .semantics { this.contentDescription = contentDescription }
    )
}

private const val TABULAR_FIGURES: String = "tnum"

/** `hero` and `statement` stop growing at 130% font scale (docs/DESIGN_LANGUAGE.md §4). */
internal const val MAX_HERO_FONT_SCALE: Float = 1.3f
