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
import androidx.compose.ui.graphics.Color
import androidx.compose.ui.res.painterResource
import androidx.compose.ui.res.stringResource
import androidx.compose.ui.text.TextStyle
import androidx.compose.ui.text.font.Font
import androidx.compose.ui.text.font.FontFamily
import androidx.compose.ui.text.font.FontWeight
import androidx.compose.ui.text.style.TextAlign
import androidx.compose.ui.unit.dp
import androidx.compose.ui.unit.sp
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
    Button(
        onClick = onClick,
        enabled = enabled,
        modifier = modifier.fillMaxWidth().heightIn(min = 56.dp),
        shape = CircleShape,
        border = BorderStroke(1.dp, stroke),
        // Waiting is said in words under the button, which keeps Google's colours while it waits.
        colors = ButtonDefaults.buttonColors(
            containerColor = fill,
            contentColor = content,
            disabledContainerColor = fill,
            disabledContentColor = content
        ),
        contentPadding = PaddingValues(horizontal = 17.dp, vertical = 14.dp)
    ) {
        Image(
            painter = painterResource(if (onInk) R.drawable.google_g_light else R.drawable.google_g_dark),
            contentDescription = null,
            modifier = Modifier.size(28.dp)
        )
        Spacer(modifier = Modifier.width(14.dp))
        Text(
            text = stringResource(R.string.continue_with_google),
            // The G stays beside the words when they wrap at large text.
            modifier = Modifier.weight(1f, fill = false),
            style = GoogleLabel,
            textAlign = TextAlign.Center
        )
    }
}

private val GoogleLabel = TextStyle(
    fontFamily = FontFamily(Font(R.font.google_sans_medium, FontWeight.Medium)),
    fontWeight = FontWeight.Medium,
    fontSize = 20.sp,
    lineHeight = 28.sp
)
