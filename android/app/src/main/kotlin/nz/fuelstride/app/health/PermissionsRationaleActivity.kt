package nz.fuelstride.app.health

import android.os.Bundle
import androidx.activity.ComponentActivity
import androidx.activity.compose.setContent
import androidx.activity.enableEdgeToEdge
import androidx.compose.foundation.layout.Arrangement
import androidx.compose.foundation.layout.Column
import androidx.compose.foundation.layout.fillMaxSize
import androidx.compose.foundation.layout.padding
import androidx.compose.foundation.rememberScrollState
import androidx.compose.foundation.verticalScroll
import androidx.compose.runtime.Composable
import androidx.compose.ui.Modifier
import androidx.compose.ui.platform.LocalUriHandler
import androidx.compose.ui.res.stringResource
import nz.fuelstride.app.R
import nz.fuelstride.core.ai.AI_KEY_PRIVACY_URL
import nz.fuelstride.design.Button
import nz.fuelstride.design.ButtonStyle
import nz.fuelstride.design.FuelstrideTheme
import nz.fuelstride.design.LocalSpacing
import nz.fuelstride.design.Role
import nz.fuelstride.design.Screen
import nz.fuelstride.design.Text
import nz.fuelstride.design.TextRole

/** The Health Connect permissions rationale and privacy policy linked from Health Connect. */
class PermissionsRationaleActivity : ComponentActivity() {
    override fun onCreate(savedInstanceState: Bundle?) {
        enableEdgeToEdge()
        super.onCreate(savedInstanceState)
        setContent {
            FuelstrideTheme {
                Rationale()
            }
        }
    }
}

@Composable
private fun Rationale() {
    val spacing = LocalSpacing.current
    val uriHandler = LocalUriHandler.current
    Screen {
        Column(
            modifier = Modifier
                .fillMaxSize()
                .verticalScroll(rememberScrollState())
                .padding(spacing.screenGutter),
            verticalArrangement = Arrangement.spacedBy(spacing.md)
        ) {
            Text(
                text = stringResource(R.string.health_rationale_title),
                role = TextRole.HeadlineMedium
            )
            Text(
                text = stringResource(R.string.health_rationale_body),
                role = TextRole.BodyLarge
            )
            Button(
                text = "Read the privacy policy",
                onClick = { uriHandler.openUri(AI_KEY_PRIVACY_URL) },
                style = ButtonStyle.Outlined,
                role = Role.Primary
            )
        }
    }
}
