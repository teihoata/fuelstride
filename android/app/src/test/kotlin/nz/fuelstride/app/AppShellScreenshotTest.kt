package nz.fuelstride.app

import androidx.compose.ui.test.junit4.ComposeContentTestRule
import androidx.compose.ui.test.junit4.v2.createComposeRule
import androidx.compose.ui.test.onAllNodesWithText
import androidx.compose.ui.test.onFirst
import androidx.compose.ui.test.onRoot
import androidx.test.ext.junit.runners.AndroidJUnit4
import com.github.takahirom.roborazzi.captureRoboImage
import nz.fuelstride.app.navigation.FuelstrideApp
import nz.fuelstride.design.FuelstrideTheme
import org.junit.Rule
import org.junit.Test
import org.junit.runner.RunWith
import org.robolectric.annotation.Config
import org.robolectric.annotation.GraphicsMode

@RunWith(AndroidJUnit4::class)
@GraphicsMode(GraphicsMode.Mode.NATIVE)
@Config(qualifiers = "w411dp-h891dp-xxhdpi")
class AppShellScreenshotTest {
    @get:Rule
    val composeRule = createComposeRule()

    @Test
    fun appShellInLightTheme() {
        composeRule.setContent {
            FuelstrideTheme(darkTheme = false, dynamicColor = false) {
                FuelstrideApp()
            }
        }
        composeRule.assertFiveTabs()
        composeRule.onRoot().captureRoboImage("src/test/screenshots/app-shell-light.png")
    }

    @Test
    fun appShellInDarkTheme() {
        composeRule.setContent {
            FuelstrideTheme(darkTheme = true, dynamicColor = false) {
                FuelstrideApp()
            }
        }
        composeRule.assertFiveTabs()
        composeRule.onRoot().captureRoboImage("src/test/screenshots/app-shell-dark.png")
    }
}

private fun ComposeContentTestRule.assertFiveTabs() {
    listOf("Today", "Train", "Fuel", "Shop", "Coach").forEach { label ->
        onAllNodesWithText(label).onFirst().assertExists()
    }
}
