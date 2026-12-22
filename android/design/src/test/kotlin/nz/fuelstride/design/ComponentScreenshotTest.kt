package nz.fuelstride.design

import androidx.compose.foundation.layout.Column
import androidx.compose.foundation.layout.padding
import androidx.compose.runtime.CompositionLocalProvider
import androidx.compose.runtime.mutableIntStateOf
import androidx.compose.ui.Modifier
import androidx.compose.ui.platform.LocalDensity
import androidx.compose.ui.test.isDialog
import androidx.compose.ui.test.junit4.v2.createComposeRule
import androidx.compose.ui.test.onNodeWithTag
import androidx.compose.ui.test.onRoot
import androidx.compose.ui.unit.Density
import androidx.compose.ui.unit.dp
import androidx.test.ext.junit.runners.AndroidJUnit4
import com.github.takahirom.roborazzi.captureRoboImage
import org.junit.Rule
import org.junit.Test
import org.junit.runner.RunWith
import org.robolectric.RuntimeEnvironment
import org.robolectric.annotation.Config
import org.robolectric.annotation.GraphicsMode

@RunWith(AndroidJUnit4::class)
@GraphicsMode(GraphicsMode.Mode.NATIVE)
@Config(qualifiers = "w411dp-h891dp-xxhdpi")
class ComponentScreenshotTest {
    @get:Rule
    val composeRule = createComposeRule()

    @Test
    fun lightScreenshots() {
        captureAll(dark = false, fontScale = 1f, suffix = "light")
    }

    @Test
    fun darkScreenshots() {
        captureAll(dark = true, fontScale = 1f, suffix = "dark")
    }

    @Test
    fun fontScale200Screenshots() {
        captureAll(dark = false, fontScale = 2f, suffix = "font200")
    }

    @Test
    fun sheetLightScreenshot() {
        captureSheet(dark = false, fontScale = 1f, suffix = "light")
    }

    @Test
    fun sheetDarkScreenshot() {
        captureSheet(dark = true, fontScale = 1f, suffix = "dark")
    }

    @Test
    fun sheetFontScale200Screenshot() {
        captureSheet(dark = false, fontScale = 2f, suffix = "font200")
    }

    private fun captureAll(dark: Boolean, fontScale: Float, suffix: String) {
        val selected = mutableIntStateOf(0)
        composeRule.setContent {
            ComponentCaseFrame(
                case = componentCases[selected.intValue],
                dark = dark,
                fontScale = fontScale
            )
        }
        componentCases.forEachIndexed { index, case ->
            composeRule.runOnIdle { selected.intValue = index }
            composeRule.waitForIdle()
            composeRule.onNodeWithTag("shot").captureRoboImage(
                "src/test/screenshots/${case.name}-$suffix.png"
            )
        }
    }

    private fun captureSheet(dark: Boolean, fontScale: Float, suffix: String) {
        RuntimeEnvironment.setFontScale(fontScale)
        composeRule.setContent {
            FuelstrideTheme(
                settings = ThemeSettings(
                    appearance = if (dark) Appearance.Dark else Appearance.Light,
                    dynamicColor = false
                ),
                reduceMotion = true,
                reduceTransparency = true
            ) {
                Sheet(
                    visible = true,
                    onDismissRequest = {},
                    title = "Plan a meal"
                ) {
                    Column {
                        Text(
                            text = "Creation flows open as a bottom sheet.",
                            modifier = Modifier.padding(bottom = 16.dp),
                            role = TextRole.BodyMedium,
                            colorRole = Role.OnSurfaceVariant
                        )
                        Button(text = "Done", onClick = {})
                    }
                }
            }
        }
        composeRule.waitForIdle()
        composeRule.onNode(isDialog()).captureRoboImage(
            "src/test/screenshots/sheet-$suffix.png"
        )
    }

    @Test
    fun galleryLightScreenshot() {
        captureGallery(dark = false, fontScale = 1f, suffix = "light")
    }

    @Test
    fun galleryDarkScreenshot() {
        captureGallery(dark = true, fontScale = 1f, suffix = "dark")
    }

    @Test
    fun galleryFontScale200Screenshot() {
        captureGallery(dark = false, fontScale = 2f, suffix = "font200")
    }

    private fun captureGallery(dark: Boolean, fontScale: Float, suffix: String) {
        composeRule.setContent {
            val density = LocalDensity.current
            CompositionLocalProvider(
                LocalDensity provides Density(density = density.density, fontScale = fontScale)
            ) {
                DesignGallery(
                    settings = ThemeSettings(
                        appearance = if (dark) Appearance.Dark else Appearance.Light,
                        dynamicColor = false
                    ),
                    reduceMotion = true,
                    reduceTransparency = true
                )
            }
        }
        composeRule.waitForIdle()
        composeRule.onRoot().captureRoboImage(
            "src/test/screenshots/gallery-$suffix.png"
        )
    }
}
