package nz.fuelstride.app

import androidx.compose.ui.semantics.Role as SemanticsRole
import androidx.compose.ui.semantics.SemanticsProperties
import androidx.compose.ui.test.SemanticsMatcher
import androidx.compose.ui.test.assertIsSelected
import androidx.compose.ui.test.hasScrollAction
import androidx.compose.ui.test.hasText
import androidx.compose.ui.test.isHeading
import androidx.compose.ui.test.junit4.v2.createComposeRule
import androidx.compose.ui.test.onAllNodesWithText
import androidx.compose.ui.test.onNodeWithContentDescription
import androidx.compose.ui.test.onNodeWithTag
import androidx.compose.ui.test.onNodeWithText
import androidx.compose.ui.test.performClick
import androidx.compose.ui.test.performScrollToNode
import androidx.test.core.app.ApplicationProvider
import androidx.test.ext.junit.runners.AndroidJUnit4
import nz.fuelstride.app.feature.coach.FakeCoachService
import nz.fuelstride.app.feature.coach.makeConsent
import nz.fuelstride.app.feature.coach.makeThreadPage
import nz.fuelstride.app.navigation.FuelstrideApp
import nz.fuelstride.core.model.ProposalListResponse
import nz.fuelstride.core.repository.Loadable
import nz.fuelstride.design.Appearance
import nz.fuelstride.design.FuelstrideTheme
import nz.fuelstride.design.ThemeSettings
import org.junit.Assert.assertTrue
import org.junit.Rule
import org.junit.Test
import org.junit.runner.RunWith
import org.robolectric.annotation.Config

@RunWith(AndroidJUnit4::class)
@Config(qualifiers = "w411dp-h891dp-xxhdpi", application = TestFuelstrideApplication::class)
class AppShellNavigationTest {
    @get:Rule
    val composeRule = createComposeRule()

    private fun tab(label: String): SemanticsMatcher =
        hasText(label) and SemanticsMatcher.expectValue(SemanticsProperties.Role, SemanticsRole.Tab)

    private fun configureCoach() {
        val application = ApplicationProvider.getApplicationContext<TestFuelstrideApplication>()
        val coach = application.container.coachService as FakeCoachService
        coach.consentStates = listOf(Loadable.Content(makeConsent(), isStale = false))
        coach.threadStates = listOf(Loadable.Content(makeThreadPage(emptyList()), isStale = false))
        coach.proposalStates = listOf(
            Loadable.Content(ProposalListResponse(emptyList(), null), isStale = false)
        )
    }

    private fun setShell() {
        composeRule.setContent {
            FuelstrideTheme(
                settings = ThemeSettings(appearance = Appearance.Light, dynamicColor = false),
                reduceMotion = true,
                reduceTransparency = true
            ) {
                FuelstrideApp()
            }
        }
        composeRule.waitUntil(CONTENT_TIMEOUT_MS) {
            composeRule.onAllNodesWithText("Good morning, Alex Tane")
                .fetchSemanticsNodes().isNotEmpty()
        }
        composeRule.waitForIdle()
    }

    @Test
    fun everyTabIsReachableAndSelectedStateFollowsNavigation() {
        configureCoach()
        setShell()
        val markers = listOf(
            "Today" to "Readiness",
            "Train" to "Plan calendar",
            "Fuel" to "Meals",
            "Shop" to "Pantry",
            "Coach" to "Ask the coach"
        )
        markers.forEach { (label, marker) ->
            composeRule.onNode(tab(label)).performClick()
            composeRule.waitUntil(CONTENT_TIMEOUT_MS) {
                composeRule.onAllNodesWithText(marker).fetchSemanticsNodes().isNotEmpty()
            }
            composeRule.waitForIdle()
            composeRule.onNode(tab(label)).assertIsSelected()
            composeRule.onNode(hasText(label) and isHeading()).assertExists()
        }
    }

    @Test
    fun contentClearsTheTopBarAndTabBarAndCoachInputSitsAboveTheTabBar() {
        configureCoach()
        setShell()
        val topBar = composeRule.onNodeWithTag("app-top-bar").fetchSemanticsNode().boundsInRoot
        val tabBar = composeRule.onNodeWithTag("app-tab-bar").fetchSemanticsNode().boundsInRoot
        val greeting = composeRule.onNodeWithText("Good morning, Alex Tane")
            .fetchSemanticsNode().boundsInRoot
        assertTrue("Today content starts below the top bar", greeting.top >= topBar.bottom)

        composeRule.onNode(hasScrollAction()).performScrollToNode(hasText("Last synced 21/12/2026 10:00"))
        composeRule.waitForIdle()
        val lastItem = composeRule.onNodeWithText("Last synced 21/12/2026 10:00")
            .fetchSemanticsNode().boundsInRoot
        assertTrue("Last Today item scrolls clear of the tab bar", lastItem.bottom <= tabBar.top)

        composeRule.onNode(tab("Coach")).performClick()
        composeRule.waitUntil(CONTENT_TIMEOUT_MS) {
            composeRule.onAllNodesWithText("Ask the coach").fetchSemanticsNodes().isNotEmpty()
        }
        composeRule.waitForIdle()
        val send = composeRule.onNodeWithContentDescription("Send message")
            .fetchSemanticsNode().boundsInRoot
        assertTrue("Coach input bar sits above the tab bar", send.bottom <= tabBar.top)
        val emptyTitle = composeRule.onNodeWithText("Ask the coach")
            .fetchSemanticsNode().boundsInRoot
        assertTrue("Coach content starts below the top bar", emptyTitle.top >= topBar.bottom)
    }

    private companion object {
        private const val CONTENT_TIMEOUT_MS: Long = 5_000
    }
}
