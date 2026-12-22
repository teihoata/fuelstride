package nz.fuelstride.app

import androidx.compose.ui.test.junit4.v2.createComposeRule
import androidx.compose.ui.test.onAllNodesWithText
import androidx.compose.ui.test.onNodeWithText
import androidx.test.ext.junit.runners.AndroidJUnit4
import nz.fuelstride.app.navigation.FuelstrideApp
import nz.fuelstride.design.Appearance
import nz.fuelstride.design.FuelstrideTheme
import nz.fuelstride.design.ThemeSettings
import org.junit.Assert.assertTrue
import org.junit.Rule
import org.junit.Test
import org.junit.runner.RunWith
import org.robolectric.annotation.Config

/** A fresh install opens onboarding instead of an empty main shell. */
class FreshInstallTestApplication : FuelstrideApplication() {
    override fun createContainer(): AppDependencies = FakeAppDependencies(
        onboardingDependencies = fakeOnboardingDependencies(completed = false)
    )
}

@RunWith(AndroidJUnit4::class)
@Config(qualifiers = "w411dp-h891dp-xxhdpi", application = FreshInstallTestApplication::class)
class FreshInstallOnboardingTest {
    @get:Rule
    val composeRule = createComposeRule()

    @Test
    fun aFreshInstallStartsOnTheWelcomeStep() {
        composeRule.setContent {
            FuelstrideTheme(
                settings = ThemeSettings(appearance = Appearance.Light, dynamicColor = false),
                reduceMotion = true,
                reduceTransparency = true
            ) {
                FuelstrideApp()
            }
        }
        composeRule.waitForIdle()
        composeRule.onNodeWithText("Get started").assertExists()
        composeRule.onNodeWithText("Train. Eat. Shop.").assertExists()
        assertTrue(
            "The tab bar is not shown before onboarding ends",
            composeRule.onAllNodesWithText("Today").fetchSemanticsNodes().isEmpty()
        )
    }
}
