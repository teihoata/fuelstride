package nz.fuelstride.app

import androidx.compose.ui.semantics.Role as SemanticsRole
import androidx.compose.ui.semantics.SemanticsProperties
import androidx.compose.ui.test.SemanticsMatcher
import androidx.compose.ui.test.assertCountEquals
import androidx.compose.ui.test.assertIsSelected
import androidx.compose.ui.test.hasTestTag
import androidx.compose.ui.test.hasText
import androidx.compose.ui.test.isHeading
import androidx.compose.ui.test.junit4.v2.createComposeRule
import androidx.compose.ui.test.onAllNodesWithTag
import androidx.compose.ui.test.onAllNodesWithText
import androidx.compose.ui.test.onNodeWithContentDescription
import androidx.compose.ui.test.onNodeWithTag
import androidx.compose.ui.test.onNodeWithText
import androidx.compose.ui.test.performClick
import androidx.compose.ui.test.performScrollTo
import androidx.compose.ui.test.performTouchInput
import androidx.compose.ui.test.swipeUp
import androidx.test.core.app.ApplicationProvider
import androidx.test.ext.junit.runners.AndroidJUnit4
import nz.fuelstride.app.feature.coach.COACH_HERO_TAG
import nz.fuelstride.app.feature.coach.FakeCoachService
import nz.fuelstride.app.feature.coach.makeConsent
import nz.fuelstride.app.feature.coach.makeThreadPage
import nz.fuelstride.app.feature.today.TODAY_HERO_TAG
import nz.fuelstride.app.feature.today.TODAY_SCROLL_TAG
import nz.fuelstride.app.navigation.FuelstrideApp
import nz.fuelstride.core.model.ProposalListResponse
import nz.fuelstride.core.repository.Loadable
import nz.fuelstride.design.Appearance
import nz.fuelstride.design.FuelstrideTheme
import nz.fuelstride.design.ThemeSettings
import org.junit.Assert.assertEquals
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
            composeRule.onAllNodesWithTag(TODAY_HERO_TAG).fetchSemanticsNodes().isNotEmpty()
        }
        composeRule.waitForIdle()
    }

    @Test
    fun everyTabIsReachableAndSelectedStateFollowsNavigation() {
        configureCoach()
        setShell()
        val markers = listOf(
            "Train" to "Plan calendar",
            "Fuel" to "Meals",
            "Shop" to "Pantry",
            "Coach" to "Ask me about your week.",
            "Today" to "Easy run"
        )
        markers.forEach { (label, marker) ->
            composeRule.onNode(tab(label)).performClick()
            composeRule.waitUntil(CONTENT_TIMEOUT_MS) {
                composeRule.onAllNodesWithText(marker).fetchSemanticsNodes().isNotEmpty()
            }
            composeRule.waitForIdle()
            composeRule.onNode(tab(label)).assertIsSelected()
            if (label == "Today") {
                composeRule.onNode(hasTestTag(TODAY_HERO_TAG) and isHeading()).assertExists()
            } else if (label == "Shop") {
                // Train, Fuel and the empty Coach open with a hero: a clear, untitled bar until scrolled.
                composeRule.onNode(hasText(label) and isHeading()).assertExists()
            }
        }
    }

    @Test
    fun todayIsFullBleedAndItsLastItemClearsTheTabBar() {
        configureCoach()
        setShell()
        val tabBar = composeRule.onNodeWithTag("app-tab-bar").fetchSemanticsNode().boundsInRoot
        val hero = composeRule.onNodeWithTag(TODAY_HERO_TAG).fetchSemanticsNode().boundsInRoot
        assertEquals("The hero runs to the top edge", 0f, hero.top, 0f)

        val synced = composeRule.onNodeWithText("LAST SYNCED 21/12/2026 10:00")
        synced.performScrollTo()
        composeRule.onNodeWithTag(TODAY_SCROLL_TAG).performTouchInput { swipeUp() }
        composeRule.waitForIdle()
        assertTrue(
            "Last Today item scrolls clear of the tab bar",
            synced.fetchSemanticsNode().boundsInRoot.bottom <= tabBar.top
        )
    }

    @Test
    fun todaysTilesAndAvatarNavigate() {
        configureCoach()
        setShell()
        composeRule.onNodeWithContentDescription("Open Fuel").performScrollTo().performClick()
        composeRule.waitForIdle()
        composeRule.onNode(tab("Fuel")).assertIsSelected()
        composeRule.onNode(tab("Today")).performClick()
        composeRule.waitForIdle()
        composeRule.onNodeWithContentDescription("Settings").performClick()
        composeRule.waitForIdle()
        composeRule.onAllNodesWithTag("app-tab-bar").assertCountEquals(0)
    }

    @Test
    fun contentClearsTheTopBarAndCoachInputSitsAboveTheTabBar() {
        configureCoach()
        setShell()
        val tabBar = composeRule.onNodeWithTag("app-tab-bar").fetchSemanticsNode().boundsInRoot
        composeRule.onNode(tab("Coach")).performClick()
        composeRule.waitUntil(CONTENT_TIMEOUT_MS) {
            composeRule.onAllNodesWithText("Ask me about your week.").fetchSemanticsNodes().isNotEmpty()
        }
        composeRule.waitForIdle()
        val hero = composeRule.onNodeWithTag(COACH_HERO_TAG).fetchSemanticsNode().boundsInRoot
        assertEquals("The empty thread's hero runs to the top edge", 0f, hero.top, 0f)
        val topBar = composeRule.onNodeWithTag("app-top-bar").fetchSemanticsNode().boundsInRoot
        val send = composeRule.onNodeWithContentDescription("Send message")
            .fetchSemanticsNode().boundsInRoot
        assertTrue("Coach input bar sits above the tab bar", send.bottom <= tabBar.top)
        val emptyTitle = composeRule.onNodeWithText("Ask me about your week.")
            .fetchSemanticsNode().boundsInRoot
        assertTrue("Coach content starts below the top bar", emptyTitle.top >= topBar.bottom)
    }

    private companion object {
        private const val CONTENT_TIMEOUT_MS: Long = 5_000
    }
}
