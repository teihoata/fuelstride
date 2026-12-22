package nz.fuelstride.app

import androidx.compose.ui.semantics.Role as SemanticsRole
import androidx.compose.ui.semantics.SemanticsProperties
import androidx.compose.ui.test.SemanticsMatcher
import androidx.compose.ui.test.assertIsSelected
import androidx.compose.ui.test.hasText
import androidx.compose.ui.test.junit4.v2.createComposeRule
import androidx.compose.ui.test.onAllNodesWithContentDescription
import androidx.compose.ui.test.onAllNodesWithTag
import androidx.compose.ui.test.onAllNodesWithText
import androidx.compose.ui.test.onNodeWithContentDescription
import androidx.compose.ui.test.onNodeWithText
import androidx.compose.ui.test.performClick
import androidx.compose.ui.test.performScrollTo
import androidx.test.core.app.ApplicationProvider
import androidx.test.ext.junit.runners.AndroidJUnit4
import kotlinx.coroutines.flow.MutableStateFlow
import nz.fuelstride.app.feature.coach.FakeCoachService
import nz.fuelstride.app.feature.coach.StreamScript
import nz.fuelstride.app.feature.coach.makeConsent
import nz.fuelstride.app.feature.coach.makeThread
import nz.fuelstride.app.feature.coach.makeThreadDetail
import nz.fuelstride.app.feature.coach.makeThreadPage
import nz.fuelstride.app.feature.shop.FakeShopGateway
import nz.fuelstride.app.feature.shop.LIST_ID
import nz.fuelstride.app.feature.shop.sampleEstimateResponse
import nz.fuelstride.app.feature.shop.sampleItem
import nz.fuelstride.app.feature.shop.sampleList
import nz.fuelstride.app.feature.today.TODAY_HERO_TAG
import nz.fuelstride.app.navigation.FuelstrideApp
import nz.fuelstride.core.model.CoachStreamEvent
import nz.fuelstride.core.model.GroceryListsResponse
import nz.fuelstride.core.model.PantryListResponse
import nz.fuelstride.core.model.ProposalListResponse
import nz.fuelstride.core.model.Retailer
import nz.fuelstride.core.network.ApiResult
import nz.fuelstride.core.repository.Loadable
import nz.fuelstride.design.Appearance
import nz.fuelstride.design.FuelstrideTheme
import nz.fuelstride.design.ThemeSettings
import org.junit.Assert.assertFalse
import org.junit.Rule
import org.junit.Test
import org.junit.runner.RunWith
import org.robolectric.annotation.Config

/** Walks the real navigation graph through every feature flow on a phone screen. */
@RunWith(AndroidJUnit4::class)
@Config(qualifiers = "w411dp-h891dp-xxhdpi", application = TestFuelstrideApplication::class)
class AppFlowWalkthroughTest {
    @get:Rule
    val composeRule = createComposeRule()

    private val application = ApplicationProvider.getApplicationContext<TestFuelstrideApplication>()

    private fun tab(label: String): SemanticsMatcher =
        hasText(label) and SemanticsMatcher.expectValue(SemanticsProperties.Role, SemanticsRole.Tab)

    private fun waitForText(text: String) {
        try {
            composeRule.waitUntil(TIMEOUT_MS) {
                composeRule.onAllNodesWithText(text, substring = true).fetchSemanticsNodes().isNotEmpty()
            }
        } catch (e: Throwable) {
            throw AssertionError("Missing text '$text'. Visible: ${composeRule.visibleTextSummary()}", e)
        }
        composeRule.waitForIdle()
    }

    private fun waitForContentDescription(description: String) {
        composeRule.waitUntil(TIMEOUT_MS) {
            composeRule.onAllNodesWithContentDescription(description).fetchSemanticsNodes().isNotEmpty()
        }
        composeRule.waitForIdle()
    }

    private fun setUpFakes() {
        val shop = application.container.shopGateway as FakeShopGateway
        val list = sampleList(items = listOf(sampleItem()))
        shop.listsFlow.value = Loadable.Content(GroceryListsResponse(listOf(list), null), isStale = false)
        shop.listFlows[LIST_ID] = MutableStateFlow(Loadable.Content(list, isStale = false))
        shop.estimateFlows[LIST_ID] = MutableStateFlow(
            Loadable.Content(sampleEstimateResponse(items = list.items), isStale = false)
        )
        shop.pantryFlow.value = Loadable.Content(PantryListResponse(emptyList(), null), isStale = false)
        shop.outboxFlow.value = emptyList()
        shop.retailersResult = ApiResult.Success(
            nz.fuelstride.app.feature.shop.retailerList(Retailer.PAKNSAVE, Retailer.NEW_WORLD)
        )

        val coach = application.container.coachService as FakeCoachService
        coach.consentStates = listOf(Loadable.Content(makeConsent(), isStale = false))
        coach.threadStates = listOf(Loadable.Content(makeThreadPage(emptyList()), isStale = false))
        coach.proposalStates = listOf(Loadable.Content(ProposalListResponse(emptyList(), null), isStale = false))
        coach.createThreadResult = ApiResult.Success(makeThread())
        coach.selectedThreadStates = listOf(
            Loadable.Content(makeThreadDetail(messages = emptyList()), isStale = false)
        )
        coach.enqueueStream(
            StreamScript.Events(
                listOf(CoachStreamEvent.TextDelta("Your training is steady."), CoachStreamEvent.Done("m1"))
            )
        )
    }

    private fun openSignatureReadyShell() {
        composeRule.setContent {
            FuelstrideTheme(
                settings = ThemeSettings(appearance = Appearance.Light, dynamicColor = false),
                reduceMotion = true,
                reduceTransparency = true
            ) {
                FuelstrideApp()
            }
        }
        composeRule.waitUntil(TIMEOUT_MS) {
            composeRule.onAllNodesWithTag(TODAY_HERO_TAG).fetchSemanticsNodes().isNotEmpty()
        }
        composeRule.waitForIdle()
    }

    private fun waitForTodayHero() {
        composeRule.waitUntil(TIMEOUT_MS) {
            composeRule.onAllNodesWithTag(TODAY_HERO_TAG).fetchSemanticsNodes().isNotEmpty()
        }
        composeRule.waitForIdle()
    }

    @Test
    fun everyTabAndItsPushedScreensOpenOnTheRealGraph() {
        setUpFakes()
        openSignatureReadyShell()

        // Today -> Fuel -> recipe -> generate week -> back.
        composeRule.onNodeWithContentDescription("Open Fuel").performScrollTo().performClick()
        composeRule.waitForIdle()
        composeRule.onNode(tab("Fuel")).assertIsSelected()
        waitForText("Meals")
        composeRule.onNodeWithText("Overnight oats with berries").performScrollTo().performClick()
        waitForText("Ingredients")
        composeRule.onNodeWithContentDescription("Back").performClick()
        composeRule.waitForIdle()
        waitForText("Meals")
        composeRule.onNodeWithText("Generate a new week").performScrollTo().performClick()
        waitForText("Check your preferences.")
        composeRule.onNodeWithContentDescription("Back").performClick()
        composeRule.waitForIdle()
        waitForText("Meals")

        // Train -> planned session detail -> back.
        composeRule.onNode(tab("Train")).performClick()
        waitForText("Build aerobic base")
        composeRule.onNodeWithText("Build aerobic base").performScrollTo().performClick()
        waitForText("Warm up")
        composeRule.onNodeWithContentDescription("Back").performClick()
        composeRule.waitForIdle()
        waitForText("Build aerobic base")

        // Shop -> Pantry, Price book and Receipt scan, back from each.
        composeRule.onNode(tab("Shop")).performClick()
        waitForText("Week of 21/12/2026")
        listOf(
            "Pantry" to "Pantry",
            "Price book" to "Price book",
            "Scan receipt" to "Scan a receipt"
        ).forEach { (action, title) ->
            composeRule.onNodeWithContentDescription(action).performClick()
            waitForText(title)
            composeRule.onNodeWithContentDescription("Back").performClick()
            composeRule.waitForIdle()
            waitForText("Week of 21/12/2026")
        }

        // Coach -> suggestion fills the composer -> send streams a reply.
        composeRule.onNode(tab("Coach")).performClick()
        waitForText("Ask me about your week.")
        composeRule.onNodeWithText("How is my training going?").performClick()
        waitForContentDescription("Send message")
        composeRule.onNodeWithContentDescription("Send message").performClick()
        waitForText("Your training is steady.")

        // Back to Today.
        composeRule.onNode(tab("Today")).performClick()
        waitForTodayHero()
    }

    @Test
    fun everySettingsSectionOpensAndSignOutReturnsToOnboarding() {
        setUpFakes()
        openSignatureReadyShell()
        composeRule.onNodeWithContentDescription("Settings").performClick()
        waitForText("Settings")

        val sections = listOf(
            "Open account" to "Signed in as",
            "Open connections" to "Health Connect",
            "Open AI" to "No AI connected yet",
            "Open privacy and data" to "AI features",
            "Open agents" to "Agents",
            "Open appearance" to "Appearance",
            "Open about" to "Licences"
        )
        sections.forEach { (action, marker) ->
            composeRule.onNodeWithContentDescription(action).performScrollTo().performClick()
            waitForText(marker)
            composeRule.onNodeWithContentDescription("Back").performScrollTo().performClick()
            composeRule.waitForIdle()
            waitForText("Settings")
        }

        composeRule.onNodeWithContentDescription("Open account").performScrollTo().performClick()
        waitForText("Signed in as")
        composeRule.onNodeWithText("Sign out").performScrollTo().performClick()
        waitForText("Get started")
        composeRule.onNodeWithText("Train. Eat. Shop.").assertExists()
        assertFalse(application.container.onboardingDependencies.progressRepository.progress.value.completed)
    }

    private companion object {
        private const val TIMEOUT_MS: Long = 5_000
    }
}
