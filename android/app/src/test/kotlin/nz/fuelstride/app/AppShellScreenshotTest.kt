package nz.fuelstride.app

import androidx.compose.runtime.CompositionLocalProvider
import androidx.compose.ui.platform.LocalDensity
import androidx.compose.ui.test.junit4.ComposeContentTestRule
import androidx.compose.ui.test.junit4.v2.createComposeRule
import androidx.compose.ui.test.onAllNodesWithTag
import androidx.compose.ui.test.onAllNodesWithText
import androidx.compose.ui.test.onFirst
import androidx.compose.ui.test.onRoot
import androidx.compose.ui.unit.Density
import androidx.test.ext.junit.runners.AndroidJUnit4
import com.github.takahirom.roborazzi.captureRoboImage
import nz.fuelstride.app.feature.today.TODAY_HERO_TAG
import nz.fuelstride.app.navigation.FuelstrideApp
import nz.fuelstride.design.Appearance
import nz.fuelstride.design.FuelstrideTheme
import nz.fuelstride.design.ThemeSettings
import org.junit.Rule
import org.junit.Test
import org.junit.runner.RunWith
import org.robolectric.annotation.Config
import org.robolectric.annotation.GraphicsMode

@RunWith(AndroidJUnit4::class)
@GraphicsMode(GraphicsMode.Mode.NATIVE)
@Config(qualifiers = "w411dp-h891dp-xxhdpi", application = TestFuelstrideApplication::class)
class AppShellScreenshotTest {
    @get:Rule
    val composeRule = createComposeRule()

    @Test
    fun appShellInLightTheme() = captureShell(dark = false, name = "light")

    @Test
    fun appShellInDarkTheme() = captureShell(dark = true, name = "dark")

    @Test
    fun appShellAt200PercentFont() = captureShell(dark = false, name = "font200", fontScale = 2f)

    @Test
    @Config(qualifiers = "w900dp-h600dp-xhdpi", application = TestFuelstrideApplication::class)
    fun appShellOnAWideScreen() = captureShell(dark = true, name = "wide")

    private fun captureShell(dark: Boolean, name: String, fontScale: Float = 1f) {
        composeRule.setContent {
            val density = LocalDensity.current
            CompositionLocalProvider(
                LocalDensity provides Density(density = density.density, fontScale = fontScale)
            ) {
                FuelstrideTheme(
                    settings = ThemeSettings(
                        appearance = if (dark) Appearance.Dark else Appearance.Light,
                        dynamicColor = false
                    ),
                    reduceMotion = true,
                    reduceTransparency = true
                ) {
                    FuelstrideApp()
                }
            }
        }
        composeRule.waitUntil(CONTENT_TIMEOUT_MS) {
            composeRule.onAllNodesWithTag(TODAY_HERO_TAG).fetchSemanticsNodes().isNotEmpty()
        }
        composeRule.waitForIdle()
        composeRule.assertFiveTabs()
        composeRule.assertTodayContent()
        composeRule.onRoot().captureRoboImage("src/test/screenshots/app-shell-$name.png")
    }

    private companion object {
        private const val CONTENT_TIMEOUT_MS: Long = 5_000
    }
}

private fun ComposeContentTestRule.assertFiveTabs() {
    listOf("Today", "Train", "Fuel", "Shop", "Coach").forEach { label ->
        onAllNodesWithText(label).onFirst().assertExists()
    }
}

private fun ComposeContentTestRule.assertTodayContent() {
    listOf("Easy run", "FUEL").forEach { label ->
        onAllNodesWithText(label).onFirst().assertExists()
    }
}
