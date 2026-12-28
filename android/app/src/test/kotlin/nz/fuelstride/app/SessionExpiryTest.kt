package nz.fuelstride.app

import androidx.compose.ui.test.junit4.v2.createComposeRule
import androidx.compose.ui.test.onNodeWithText
import androidx.test.core.app.ApplicationProvider
import androidx.test.ext.junit.runners.AndroidJUnit4
import kotlinx.coroutines.flow.MutableStateFlow
import nz.fuelstride.app.navigation.FuelstrideApp
import nz.fuelstride.design.Appearance
import nz.fuelstride.design.FuelstrideTheme
import nz.fuelstride.design.ThemeSettings
import org.junit.Assert.assertFalse
import org.junit.Rule
import org.junit.Test
import org.junit.runner.RunWith
import org.robolectric.annotation.Config

/** A finished onboarding whose session the test can end. */
class SessionExpiryTestApplication : FuelstrideApplication() {
    internal val ended = MutableStateFlow(false)

    override fun createContainer(): AppDependencies = FakeAppDependencies(sessionEnded = ended)
}

@RunWith(AndroidJUnit4::class)
@Config(qualifiers = "w411dp-h891dp-xxhdpi", application = SessionExpiryTestApplication::class)
class SessionExpiryTest {
    @get:Rule
    val composeRule = createComposeRule()

    @Test
    fun anEndedSessionGoesBackToSignInAndSaysWhy() {
        val application = ApplicationProvider.getApplicationContext<SessionExpiryTestApplication>()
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

        application.ended.value = true
        composeRule.waitForIdle()

        composeRule.onNodeWithText("Let's get you in.").assertExists()
        composeRule.onNodeWithText("You've been signed out. Sign in again to carry on.").assertExists()
        assertFalse(application.container.onboardingDependencies.progressRepository.progress.value.completed)
    }
}
