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
@Config(qualifiers = "w411dp-h891dp-xxhdpi", application = TestFuelstrideApplication::class)
class AppShellScreenshotTest {
    @get:Rule
    val composeRule = createComposeRule()

    @Test
    fun appShellInLightTheme() = captureShell(dark = false, name = "light")

    @Test
    fun appShellInDarkTheme() = captureShell(dark = true, name = "dark")

    private fun captureShell(dark: Boolean, name: String) {
        composeRule.setContent {
            FuelstrideTheme(darkTheme = dark, dynamicColor = false) {
                FuelstrideApp()
            }
        }
        composeRule.waitUntil(CONTENT_TIMEOUT_MS) {
            composeRule.onAllNodesWithText("Good morning, Alex Tane").fetchSemanticsNodes().isNotEmpty()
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
    listOf("Readiness", "Easy run", "Fuel").forEach { label ->
        onAllNodesWithText(label).onFirst().assertExists()
    }
}
