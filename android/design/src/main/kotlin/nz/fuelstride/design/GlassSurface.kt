@file:Suppress("MatchingDeclarationName")

package nz.fuelstride.design

import android.os.Build
import androidx.compose.foundation.background
import androidx.compose.foundation.layout.Box
import androidx.compose.foundation.layout.BoxScope
import androidx.compose.material3.MaterialTheme
import androidx.compose.runtime.Composable
import androidx.compose.runtime.ProvidableCompositionLocal
import androidx.compose.runtime.Stable
import androidx.compose.runtime.compositionLocalOf
import androidx.compose.runtime.remember
import androidx.compose.ui.Modifier
import androidx.compose.ui.draw.clip
import androidx.compose.ui.graphics.Shape
import androidx.compose.ui.unit.dp
import dev.chrisbanes.haze.HazeState
import dev.chrisbanes.haze.HazeTint
import dev.chrisbanes.haze.hazeEffect
import dev.chrisbanes.haze.hazeSource
import dev.chrisbanes.haze.rememberHazeState

/** Holds the backdrop source state shared by the glass chrome on a screen. */
@Stable
public class GlassState internal constructor(internal val hazeState: HazeState)

/** The glass state for the current screen, if one has been provided by [Screen]. */
public val LocalGlassState: ProvidableCompositionLocal<GlassState?> = compositionLocalOf { null }

/** Remembers a glass state for a screen's backdrop source and chrome. */
@Composable
public fun rememberGlassState(): GlassState {
    val blurEnabled = Build.VERSION.SDK_INT >= Build.VERSION_CODES.S && !LocalReduceTransparency.current
    val hazeState = rememberHazeState(blurEnabled = blurEnabled)
    return remember(hazeState) { GlassState(hazeState) }
}

/**
 * Marks content as the backdrop that [GlassSurface] blurs. Screens use [Screen] instead of
 * calling this directly.
 */
public fun Modifier.glassSource(state: GlassState): Modifier = hazeSource(state.hazeState)

/**
 * The one glass surface in the app (docs/DESIGN_LANGUAGE.md §2).
 *
 * On Android 12+ with a [GlassState] and transparency enabled, draws a Haze backdrop blur under a
 * 72% `surfaceContainer` tint. Below Android 12, without a backdrop, or when the system reduces
 * transparency, draws opaque `surfaceContainerHigh`.
 */
@Composable
public fun GlassSurface(
    modifier: Modifier = Modifier,
    shape: Shape = FuelstrideTokens.cardShape,
    glassState: GlassState? = LocalGlassState.current,
    content: @Composable BoxScope.() -> Unit
) {
    val colorScheme = MaterialTheme.colorScheme
    val containerColor = colorScheme.surfaceContainer
    val opaqueColor = colorScheme.surfaceContainerHigh
    val reduceTransparency = LocalReduceTransparency.current
    val activeState = glassState?.takeIf {
        Build.VERSION.SDK_INT >= Build.VERSION_CODES.S && !reduceTransparency
    }
    val surfaceModifier = if (activeState != null) {
        modifier
            .clip(shape)
            .hazeEffect(state = activeState.hazeState) {
                blurEnabled = true
                backgroundColor = containerColor
                tints = listOf(HazeTint(containerColor.copy(alpha = GLASS_TINT_ALPHA)))
                blurRadius = GLASS_BLUR_RADIUS
                noiseFactor = GLASS_NOISE
            }
    } else {
        modifier
            .clip(shape)
            .background(opaqueColor, shape)
    }
    Box(modifier = surfaceModifier, content = content)
}

private const val GLASS_TINT_ALPHA: Float = 0.72f
private const val GLASS_NOISE: Float = 0.08f
private val GLASS_BLUR_RADIUS = 20.dp
