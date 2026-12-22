package nz.fuelstride.app.feature.onboarding

import androidx.compose.foundation.BorderStroke
import androidx.compose.foundation.Image
import androidx.compose.foundation.layout.PaddingValues
import androidx.compose.foundation.layout.Spacer
import androidx.compose.foundation.layout.fillMaxWidth
import androidx.compose.foundation.layout.heightIn
import androidx.compose.foundation.layout.size
import androidx.compose.foundation.layout.width
import androidx.compose.foundation.shape.CircleShape
import androidx.compose.material3.Button
import androidx.compose.material3.ButtonDefaults
import androidx.compose.material3.Text
import androidx.compose.runtime.Composable
import androidx.compose.ui.Modifier
import androidx.compose.ui.draw.alpha
import androidx.compose.ui.graphics.Color
import androidx.compose.ui.layout.layout
import androidx.compose.ui.res.painterResource
import androidx.compose.ui.res.stringResource
import androidx.compose.ui.text.TextStyle
import androidx.compose.ui.text.font.Font
import androidx.compose.ui.text.font.FontFamily
import androidx.compose.ui.text.font.FontWeight
import androidx.compose.ui.text.rememberTextMeasurer
import androidx.compose.ui.text.style.TextAlign
import androidx.compose.ui.unit.Constraints
import androidx.compose.ui.unit.dp
import androidx.compose.ui.unit.sp
import kotlin.math.ceil
import nz.fuelstride.app.R
import nz.fuelstride.design.LocalDarkTheme

/**
 * Google's sign-in button, to its branding guidelines: their "G" unaltered, approved wording,
 * Google Sans Medium and the colours of their light or dark theme. The one place colours are
 * written out, because they are Google's and not ours to theme. The light theme goes on our ink
 * and the dark theme on our paper, so it is the loudest thing on the page. Every measure is the
 * 40dp original scaled by 1.4.
 * https://developers.google.com/identity/branding-guidelines
 */
@Composable
internal fun GoogleButton(onClick: () -> Unit, enabled: Boolean, modifier: Modifier = Modifier) {
    val onInk = LocalDarkTheme.current
    val fill = if (onInk) Color(0xFFFFFFFF) else Color(0xFF131314)
    val content = if (onInk) Color(0xFF1F1F1F) else Color(0xFFE3E3E3)
    val stroke = if (onInk) Color(0xFF747775) else Color(0xFF8E918F)
    // Disabled is faded as Google's own web button does it.
    val shown = if (enabled) 1f else DISABLED_ALPHA
    val measurer = rememberTextMeasurer()
    val label = stringResource(R.string.continue_with_google)
    Button(
        onClick = onClick,
        enabled = enabled,
        modifier = modifier.fillMaxWidth().heightIn(min = 56.dp),
        shape = CircleShape,
        border = BorderStroke(1.dp, stroke.copy(alpha = shown)),
        colors = ButtonDefaults.buttonColors(
            containerColor = fill,
            contentColor = content,
            disabledContainerColor = fill.copy(alpha = shown),
            disabledContentColor = content.copy(alpha = shown)
        ),
        contentPadding = PaddingValues(horizontal = 17.dp, vertical = 14.dp)
    ) {
        Image(
            painter = painterResource(R.drawable.google_g),
            contentDescription = null,
            modifier = Modifier.size(28.dp).alpha(shown)
        )
        Spacer(modifier = Modifier.width(14.dp))
        Text(
            text = label,
            // As wide as its longest line, so the G stays beside the words when they wrap.
            modifier = Modifier.layout { measurable, constraints ->
                val lines = measurer.measure(
                    label,
                    GoogleLabel,
                    constraints = Constraints(maxWidth = constraints.maxWidth)
                )
                val widest = (0 until lines.lineCount).maxOf { lines.getLineRight(it) - lines.getLineLeft(it) }
                val placeable = measurable.measure(
                    constraints.copy(minWidth = 0, maxWidth = ceil(widest).toInt().coerceAtMost(constraints.maxWidth))
                )
                layout(placeable.width, placeable.height) { placeable.place(0, 0) }
            },
            style = GoogleLabel,
            textAlign = TextAlign.Center
        )
    }
}

private const val DISABLED_ALPHA: Float = 0.38f

private val GoogleLabel = TextStyle(
    fontFamily = FontFamily(Font(R.font.google_sans_medium, FontWeight.Medium)),
    fontWeight = FontWeight.Medium,
    fontSize = 20.sp,
    lineHeight = 28.sp
)
