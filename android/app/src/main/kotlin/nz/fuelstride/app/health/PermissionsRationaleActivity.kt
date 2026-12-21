package nz.fuelstride.app.health

import android.os.Bundle
import androidx.activity.ComponentActivity
import androidx.activity.compose.setContent
import androidx.activity.enableEdgeToEdge
import androidx.compose.foundation.layout.Column
import androidx.compose.foundation.layout.Spacer
import androidx.compose.foundation.layout.fillMaxSize
import androidx.compose.foundation.layout.height
import androidx.compose.foundation.layout.padding
import androidx.compose.foundation.rememberScrollState
import androidx.compose.foundation.verticalScroll
import androidx.compose.runtime.Composable
import androidx.compose.ui.Modifier
import androidx.compose.ui.res.stringResource
import nz.fuelstride.app.R
import nz.fuelstride.design.FuelstrideTheme
import nz.fuelstride.design.LocalSpacing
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
    Screen {
        Column(
            modifier = Modifier
                .fillMaxSize()
                .verticalScroll(rememberScrollState())
                .padding(spacing.screenGutter)
        ) {
            Text(
                text = stringResource(R.string.health_rationale_title),
                role = TextRole.HeadlineMedium
            )
            Spacer(modifier = Modifier.height(spacing.md))
            Text(
                text = stringResource(R.string.health_rationale_body),
                role = TextRole.BodyLarge
            )
        }
    }
}
