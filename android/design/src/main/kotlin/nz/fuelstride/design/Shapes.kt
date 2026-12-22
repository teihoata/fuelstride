@file:Suppress("MagicNumber")

package nz.fuelstride.design

import androidx.compose.foundation.shape.RoundedCornerShape
import androidx.compose.ui.geometry.Size
import androidx.compose.ui.graphics.Outline
import androidx.compose.ui.graphics.Path
import androidx.compose.ui.graphics.Shape
import androidx.compose.ui.unit.Density
import androidx.compose.ui.unit.Dp
import androidx.compose.ui.unit.LayoutDirection
import androidx.compose.ui.unit.dp
import kotlin.math.PI
import kotlin.math.cos
import kotlin.math.min
import kotlin.math.sin

/**
 * The scallop "cookie" shape from docs/DESIGN_LANGUAGE.md §3: [lobes] rounded lobes around the
 * edge, each dipping inward by [depth] of the outer radius. The token is `shape.scallop`.
 */
public class ScallopShape(
    public val lobes: Int = GeneratedTokens.Shape.scallop.lobes,
    public val depth: Float = GeneratedTokens.Shape.scallop.depth
) : Shape {
    override fun createOutline(size: Size, layoutDirection: LayoutDirection, density: Density): Outline {
        val path = Path()
        val half = min(size.width, size.height) / 2f
        val centreX = size.width / 2f
        val centreY = size.height / 2f
        // A lobe peaks at half the bounds; its valley dips inward by `depth` of that radius.
        val outerRadius = half
        val lobeDepth = outerRadius * depth / 2f
        val steps = lobes * 24
        for (index in 0..steps) {
            val angle = index.toFloat() / steps * 2f * PI.toFloat()
            val radius = outerRadius - lobeDepth * (1f - cos(lobes * angle))
            val x = centreX + radius * cos(angle)
            val y = centreY + radius * sin(angle)
            if (index == 0) path.moveTo(x, y) else path.lineTo(x, y)
        }
        path.close()
        return Outline.Generic(path)
    }
}

/** The hero card shape: `xl` on the top-leading and bottom-trailing corners, `lg` on the others. */
public fun heroCardShape(): RoundedCornerShape = RoundedCornerShape(
    topStart = GeneratedTokens.Shape.xl.dp,
    topEnd = GeneratedTokens.Shape.lg.dp,
    bottomStart = GeneratedTokens.Shape.lg.dp,
    bottomEnd = GeneratedTokens.Shape.xl.dp
)

/** The scallop shape built from the generated `shape.scallop` token. */
public fun scallopShape(): ScallopShape = ScallopShape()

/** Corner radius helpers from the generated shape tokens. */
public object FuelstrideShapes {
    /** Asymmetric hero card corners (docs/DESIGN_LANGUAGE.md §3). */
    public val heroCard: RoundedCornerShape = heroCardShape()

    /** The 12-lobed scallop. */
    public val scallop: ScallopShape = scallopShape()

    /** `xs` radius. */
    public val xs: Dp = GeneratedTokens.Shape.xs.dp

    /** `sm` radius. */
    public val sm: Dp = GeneratedTokens.Shape.sm.dp

    /** `md` radius. */
    public val md: Dp = GeneratedTokens.Shape.md.dp

    /** `lg` radius. */
    public val lg: Dp = GeneratedTokens.Shape.lg.dp

    /** `xl` radius. */
    public val xl: Dp = GeneratedTokens.Shape.xl.dp
}
