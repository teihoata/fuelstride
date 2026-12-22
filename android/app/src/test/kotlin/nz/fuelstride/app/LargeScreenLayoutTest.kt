package nz.fuelstride.app

import androidx.compose.ui.semantics.Role as SemanticsRole
import androidx.compose.ui.semantics.SemanticsProperties
import androidx.compose.ui.test.SemanticsMatcher
import androidx.compose.ui.test.assertIsSelected
import androidx.compose.ui.test.hasText
import androidx.compose.ui.test.junit4.v2.createComposeRule
import androidx.compose.ui.test.onAllNodesWithTag
import androidx.compose.ui.test.onAllNodesWithText
import androidx.compose.ui.test.onNodeWithContentDescription
import androidx.compose.ui.test.onNodeWithTag
import androidx.compose.ui.test.onRoot
import androidx.compose.ui.test.performClick
import androidx.test.core.app.ApplicationProvider
import androidx.test.ext.junit.runners.AndroidJUnit4
import com.github.takahirom.roborazzi.captureRoboImage
import kotlinx.coroutines.flow.MutableStateFlow
import nz.fuelstride.app.feature.coach.FakeCoachService
import nz.fuelstride.app.feature.coach.makeConsent
import nz.fuelstride.app.feature.coach.makeThreadPage
import nz.fuelstride.app.feature.shop.FakeShopGateway
import nz.fuelstride.app.feature.shop.LIST_ID
import nz.fuelstride.app.feature.shop.sampleEstimateResponse
import nz.fuelstride.app.feature.shop.sampleItem
import nz.fuelstride.app.feature.shop.sampleList
import nz.fuelstride.app.feature.today.TODAY_HERO_TAG
import nz.fuelstride.app.navigation.FuelstrideApp
import nz.fuelstride.core.model.GroceryListsResponse
import nz.fuelstride.core.model.PantryListResponse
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
import org.robolectric.annotation.GraphicsMode

/** Large-screen layout check: the floating pill becomes a leading rail and content keeps clear of it. */
@RunWith(AndroidJUnit4::class)
@GraphicsMode(GraphicsMode.Mode.NATIVE)
@Config(qualifiers = "w1024dp-h768dp-xhdpi", application = TestFuelstrideApplication::class)
class LargeScreenLayoutTest {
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

        val coach = application.container.coachService as FakeCoachService
        coach.consentStates = listOf(Loadable.Content(makeConsent(), isStale = false))
        coach.threadStates = listOf(Loadable.Content(makeThreadPage(emptyList()), isStale = false))
        coach.proposalStates = listOf(Loadable.Content(ProposalListResponse(emptyList(), null), isStale = false))
    }

    private fun showShell() {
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

    @Test
    fun railSitsOnTheLeadingEdgeAndContentClearsIt() {
        setUpFakes()
        showShell()
        val tabBar = composeRule.onNodeWithTag("app-tab-bar").fetchSemanticsNode().boundsInRoot
        val min = with(composeRule.density) { 160 * density }
        assertTrue("Tab bar is a leading rail", tabBar.left <= 1f && tabBar.right <= min + 1f)
        val hero = composeRule.onNodeWithTag("today-hero").fetchSemanticsNode().boundsInRoot
        assertTrue("Today content clears the rail", hero.left >= min - 1f)
    }

    @Test
    fun capturesEveryTabAndSettingsOnALargeScreen() {
        setUpFakes()
        showShell()
        composeRule.onRoot().captureRoboImage("src/test/screenshots/large-screen-today.png")

        listOf(
            "Train" to "Build aerobic base",
            "Fuel" to "Meals",
            "Shop" to "Week of 21/12/2026",
            "Coach" to "Ask me about your week."
        ).forEach { (label, marker) ->
            composeRule.onNode(tab(label)).performClick()
            waitForText(marker)
            composeRule.onNode(tab(label)).assertIsSelected()
            composeRule.onRoot().captureRoboImage(
                "src/test/screenshots/large-screen-${label.lowercase()}.png"
            )
        }

        composeRule.onNodeWithContentDescription("Settings").performClick()
        waitForText("Settings")
        composeRule.onRoot().captureRoboImage("src/test/screenshots/large-screen-settings.png")
    }

    private companion object {
        private const val TIMEOUT_MS: Long = 5_000
    }
}
