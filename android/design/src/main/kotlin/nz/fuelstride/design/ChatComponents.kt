@file:Suppress("MatchingDeclarationName")

package nz.fuelstride.design

import androidx.compose.animation.core.LinearEasing
import androidx.compose.animation.core.RepeatMode
import androidx.compose.animation.core.animateFloat
import androidx.compose.animation.core.infiniteRepeatable
import androidx.compose.animation.core.rememberInfiniteTransition
import androidx.compose.animation.core.tween
import androidx.compose.foundation.Canvas
import androidx.compose.foundation.background
import androidx.compose.foundation.layout.Box
import androidx.compose.foundation.layout.Row
import androidx.compose.foundation.layout.fillMaxWidth
import androidx.compose.foundation.layout.height
import androidx.compose.foundation.layout.padding
import androidx.compose.foundation.layout.widthIn
import androidx.compose.foundation.shape.RoundedCornerShape
import androidx.compose.material3.MaterialTheme
import androidx.compose.runtime.Composable
import androidx.compose.runtime.getValue
import androidx.compose.ui.Alignment
import androidx.compose.ui.Modifier
import androidx.compose.ui.draw.clip
import androidx.compose.ui.geometry.Offset
import androidx.compose.ui.graphics.Brush
import androidx.compose.ui.graphics.Color
import androidx.compose.ui.unit.dp

/**
 * The gradient stops for a person's [Bubble] (docs/DESIGN_LANGUAGE.md §8): Dusk runs from the
 * field's mid colour to its vivid colour, where white text measures 4.5:1 on both; Stride and Fuel
 * run from deep to mid so body text stays legible.
 */
internal fun bubbleGradientColours(energy: Energy, dark: Boolean): List<Color> {
    val stops = GeneratedTokens.Fields.token(energy.field).stops(dark)
    return if (energy == Energy.Dusk) listOf(stops[1], stops[2]) else listOf(stops[0], stops[1])
}

/** Who wrote a [Bubble]: the person or the coach. */
public enum class BubbleAuthor {
    User,
    Coach
}

/**
 * Chat bubbles (docs/DESIGN_LANGUAGE.md §8): the person's on their energy field colour with
 * `onField` text, the coach's on `surfaceContainerHigh`. A streaming reply shows a soft shimmer
 * along its last line.
 */
@Suppress("LongMethod")
@Composable
public fun Bubble(
    text: String,
    author: BubbleAuthor,
    modifier: Modifier = Modifier,
    energy: Energy = LocalEnergy.current,
    streaming: Boolean = false
) {
    val dark = LocalDarkTheme.current
    val reduceMotion = LocalReduceMotion.current
    val colorScheme = MaterialTheme.colorScheme
    val shape = if (author == BubbleAuthor.User) {
        RoundedCornerShape(
            topStart = GeneratedTokens.Shape.lg.dp,
            topEnd = GeneratedTokens.Shape.lg.dp,
            bottomEnd = GeneratedTokens.Shape.sm.dp,
            bottomStart = GeneratedTokens.Shape.lg.dp
        )
    } else {
        RoundedCornerShape(
            topStart = GeneratedTokens.Shape.sm.dp,
            topEnd = GeneratedTokens.Shape.lg.dp,
            bottomEnd = GeneratedTokens.Shape.lg.dp,
            bottomStart = GeneratedTokens.Shape.lg.dp
        )
    }
    val bubbleModifier = if (author == BubbleAuthor.User) {
        val colours = bubbleGradientColours(energy, dark)
        Modifier.background(
            Brush.linearGradient(colours),
            shape
        )
    } else {
        Modifier.background(colorScheme.surfaceContainerHigh, shape)
    }
    Row(
        modifier = modifier.fillMaxWidth(),
        horizontalArrangement = if (author == BubbleAuthor.User) {
            androidx.compose.foundation.layout.Arrangement.End
        } else {
            androidx.compose.foundation.layout.Arrangement.Start
        }
    ) {
        Box(
            modifier = Modifier
                .widthIn(max = 292.dp)
                .clip(shape)
                .then(bubbleModifier)
        ) {
            Text(
                text = text,
                modifier = Modifier.padding(horizontal = 18.dp, vertical = 14.dp),
                role = TextRole.BodyLarge,
                colorRole = if (author == BubbleAuthor.User) Role.OnField else Role.OnSurface
            )
            if (streaming) {
                StreamingShimmer(
                    color = if (author == BubbleAuthor.User) {
                        colorScheme.colorFor(Role.OnField)
                    } else {
                        colorScheme.primaryContainer
                    },
                    reduceMotion = reduceMotion,
                    modifier = Modifier
                        .align(Alignment.BottomStart)
                        .fillMaxWidth()
                        .height(26.dp)
                        .padding(horizontal = 18.dp)
                        .padding(bottom = 12.dp)
                )
            }
        }
    }
}

@Composable
private fun StreamingShimmer(color: Color, reduceMotion: Boolean, modifier: Modifier = Modifier) {
    val progress = if (reduceMotion) {
        0.5f
    } else {
        val transition = rememberInfiniteTransition(label = "bubbleShimmer")
        val animated by transition.animateFloat(
            initialValue = 0f,
            targetValue = 1f,
            animationSpec = infiniteRepeatable(
                animation = tween(durationMillis = 1400, easing = LinearEasing),
                repeatMode = RepeatMode.Restart
            ),
            label = "bubbleShimmerProgress"
        )
        animated
    }
    Canvas(modifier = modifier.padding(top = 10.dp)) {
        val shimmerWidth = size.width * 0.45f
        val start = (size.width + shimmerWidth) * progress - shimmerWidth
        drawRect(
            brush = Brush.horizontalGradient(
                colors = listOf(
                    Color.Transparent,
                    color.copy(alpha = 0.35f),
                    Color.Transparent
                ),
                startX = start,
                endX = start + shimmerWidth
            ),
            topLeft = Offset(0f, 0f),
            size = size
        )
    }
}
