@file:Suppress("MagicNumber", "MatchingDeclarationName")

package nz.fuelstride.design

import androidx.compose.animation.core.Animatable
import androidx.compose.animation.core.FiniteAnimationSpec
import androidx.compose.animation.core.animateFloatAsState
import androidx.compose.animation.core.tween
import androidx.compose.foundation.gestures.awaitEachGesture
import androidx.compose.foundation.gestures.awaitFirstDown
import androidx.compose.foundation.gestures.waitForUpOrCancellation
import androidx.compose.material3.MaterialTheme
import androidx.compose.material3.Text as M3Text
import androidx.compose.runtime.Composable
import androidx.compose.runtime.LaunchedEffect
import androidx.compose.runtime.getValue
import androidx.compose.runtime.mutableStateOf
import androidx.compose.runtime.remember
import androidx.compose.runtime.rememberCoroutineScope
import androidx.compose.runtime.setValue
import androidx.compose.ui.Modifier
import androidx.compose.ui.draw.clipToBounds
import androidx.compose.ui.graphics.graphicsLayer
import androidx.compose.ui.input.pointer.pointerInput
import androidx.compose.ui.layout.onPlaced
import androidx.compose.ui.layout.positionInParent
import androidx.compose.ui.platform.LocalDensity
import androidx.compose.ui.semantics.clearAndSetSemantics
import androidx.compose.ui.semantics.contentDescription
import androidx.compose.ui.text.TextStyle
import androidx.compose.ui.unit.Density
import androidx.compose.ui.unit.dp
import kotlinx.coroutines.delay
import kotlinx.coroutines.launch

/** Motion tokens with reduced-motion fallbacks, including the `bouncy` spring. */
public object FuelstrideMotionDefaults {
    /** Stagger between arriving elements (docs/DESIGN_LANGUAGE.md §6). */
    public const val ARRIVE_STAGGER_MILLIS: Int = 40

    /** One field drift cycle in milliseconds (about 20 seconds). */
    public const val FIELD_DRIFT_MILLIS: Int = 20_000

    /** The cross-fade duration when reduce motion is on. */
    public const val REDUCED_FADE_MILLIS: Int = 150

    /** The `spatial.bouncy` spring for squash, ticks, the tab blob and celebration. */
    public fun <T> bouncy(reduceMotion: Boolean): FiniteAnimationSpec<T> =
        FuelstrideMotion.spec(GeneratedTokens.Motion.spatialBouncy, reduceMotion)
}

/**
 * Squashes anything pressable to 96% with the `bouncy` spring and lets it spring back
 * (docs/DESIGN_LANGUAGE.md §3). With reduce motion on, the scale does not change.
 */
@Composable
public fun Modifier.pressSquash(enabled: Boolean = true): Modifier {
    val reduceMotion = LocalReduceMotion.current
    if (!enabled || reduceMotion) return this
    var pressed by remember { mutableStateOf(false) }
    val scale by animateFloatAsState(
        targetValue = if (pressed) PRESS_SCALE else 1f,
        animationSpec = motionSpec(GeneratedTokens.Motion.spatialBouncy),
        label = "pressSquash"
    )
    return this
        .graphicsLayer {
            scaleX = scale
            scaleY = scale
        }
        .pointerInput(enabled) {
            awaitEachGesture {
                awaitFirstDown(requireUnconsumed = false)
                pressed = true
                waitForUpOrCancellation()
                pressed = false
            }
        }
}

private const val PRESS_SCALE: Float = 0.96f

/**
 * Slides a child to its new place with `bouncy` when it moves within its parent, such as a ticked
 * row moving down a list. Give the child a stable `key`. With reduce motion on it jumps.
 */
@Composable
public fun Modifier.slideOnMove(): Modifier {
    if (LocalReduceMotion.current) return this
    val spec = motionSpec<Float>(GeneratedTokens.Motion.spatialBouncy)
    val offset = remember { Animatable(0f) }
    val scope = rememberCoroutineScope()
    var lastY by remember { mutableStateOf<Float?>(null) }
    return this
        .onPlaced { coordinates ->
            val y = coordinates.positionInParent().y
            val previous = lastY
            lastY = y
            if (previous != null && previous != y) {
                scope.launch {
                    offset.snapTo(offset.value + previous - y)
                    offset.animateTo(0f, spec)
                }
            }
        }
        .graphicsLayer { translationY = offset.value }
}

/** The arrive animation value: 0 at first appearance, springing to 1 once per visit. */
@Composable
public fun rememberArriveProgress(reduceMotion: Boolean = LocalReduceMotion.current, index: Int = 0): Float {
    val progress = remember { Animatable(if (reduceMotion) 1f else 0f) }
    LaunchedEffect(reduceMotion, index) {
        if (reduceMotion) {
            progress.snapTo(1f)
        } else {
            if (index > 0) delay(FuelstrideMotionDefaults.ARRIVE_STAGGER_MILLIS * index.toLong())
            progress.snapTo(0f)
            progress.animateTo(
                targetValue = 1f,
                animationSpec = FuelstrideMotion.spatialDefault(reduceMotion = false)
            )
        }
    }
    return progress.value
}

/**
 * A number whose digits roll to a new value (docs/DESIGN_LANGUAGE.md §8). When [value] changes,
 * each digit rolls forward to its new digit; with [startFromZero] on, the first appearance rolls up
 * from zero. With reduce motion on, the value changes with a 150 ms cross-fade instead.
 */
@Suppress("LongMethod", "LongParameterList")
@Composable
public fun RollingNumber(
    value: Long,
    modifier: Modifier = Modifier,
    role: TextRole = TextRole.Hero,
    colorRole: Role = Role.OnSurface,
    startFromZero: Boolean = false,
    formatter: (Long) -> String = { it.toString() },
    contentDescription: String? = null
) {
    val reduceMotion = LocalReduceMotion.current
    val target = remember(value, formatter) { formatter(value) }
    val previous = remember { mutableStateOf<String?>(null) }
    val fromText = if (previous.value == null && startFromZero) zeroLike(target) else previous.value ?: target
    val roll = remember(value) { Animatable(if (reduceMotion) 1f else 0f) }
    LaunchedEffect(target, reduceMotion) {
        if (reduceMotion) {
            roll.snapTo(1f)
        } else {
            roll.snapTo(0f)
            roll.animateTo(1f, animationSpec = FuelstrideMotion.spatialDefault(reduceMotion = false))
        }
        previous.value = target
    }
    val from = if (previous.value == null) fromText else previous.value ?: target
    val style = role.style(MaterialTheme.typography)
    val color = MaterialTheme.colorScheme.colorFor(colorRole)
    val description = contentDescription ?: target
    val cap = role == TextRole.Hero || role == TextRole.Statement
    val density = LocalDensity.current
    val content: @Composable () -> Unit = {
        RollingDigits(
            from = from,
            to = target,
            progress = if (reduceMotion) 1f else roll.value,
            style = style,
            color = color,
            modifier = modifier,
            description = description
        )
    }
    if (cap) {
        androidx.compose.runtime.CompositionLocalProvider(
            LocalDensity provides Density(density.density, minOf(density.fontScale, MAX_HERO_FONT_SCALE)),
            content = content
        )
    } else {
        content()
    }
}

private fun zeroLike(target: String): String = target.map { character ->
    if (character.isDigit()) '0' else character
}.joinToString("")

@Suppress("LongMethod")
@Composable
private fun RollingDigits(
    from: String,
    to: String,
    progress: Float,
    style: TextStyle,
    color: androidx.compose.ui.graphics.Color,
    modifier: Modifier,
    description: String
) {
    val alignedFrom = from.padStart(to.length, ' ')
    val alignedTo = to.padStart(alignedFrom.length, ' ')
    androidx.compose.foundation.layout.Row(
        modifier = modifier
            .clipToBounds()
            .clearAndSetSemantics { contentDescription = description }
    ) {
        alignedTo.forEachIndexed { index, targetChar ->
            val sourceChar = alignedFrom.getOrElse(index) { targetChar }
            if (targetChar.isDigit() && sourceChar.isDigit()) {
                val startDigit = sourceChar - '0'
                val endDigit = targetChar - '0'
                val delta = (endDigit - startDigit + 10) % 10
                val rolled = startDigit + delta * progress
                androidx.compose.foundation.layout.Box(
                    modifier = Modifier
                        .clipToBounds()
                        .graphicsLayer {
                            // The digit cells are stacked vertically; show the rolled digit.
                            translationY = 0f
                        },
                    contentAlignment = androidx.compose.ui.Alignment.TopCenter
                ) {
                    M3Text(
                        text = "${(rolled.toInt() % 10 + 10) % 10}",
                        style = style.copy(fontFeatureSettings = "tnum"),
                        color = color,
                        maxLines = 1
                    )
                }
            } else {
                M3Text(
                    text = targetChar.toString(),
                    style = style.copy(fontFeatureSettings = "tnum"),
                    color = color,
                    maxLines = 1
                )
            }
        }
    }
}

/** A vertical roll-up wrapper: content slides up as the arrive [progress] goes from 0 to 1. */
@Composable
public fun ArriveRollUp(progress: Float, modifier: Modifier = Modifier, content: @Composable () -> Unit) {
    androidx.compose.foundation.layout.Box(
        modifier = modifier.graphicsLayer {
            alpha = progress.coerceIn(0f, 1f)
            translationY = (1f - progress) * 24f * density
        }
    ) {
        content()
    }
}

internal fun <T> reducedMotionTween(): FiniteAnimationSpec<T> = tween(FuelstrideMotionDefaults.REDUCED_FADE_MILLIS)
