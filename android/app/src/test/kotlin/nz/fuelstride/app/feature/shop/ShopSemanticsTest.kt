package nz.fuelstride.app.feature.shop

import androidx.compose.ui.semantics.SemanticsProperties
import androidx.compose.ui.test.SemanticsMatcher
import androidx.compose.ui.test.assert
import androidx.compose.ui.test.assertHeightIsAtLeast
import androidx.compose.ui.test.assertIsOff
import androidx.compose.ui.test.assertIsOn
import androidx.compose.ui.test.hasContentDescription
import androidx.compose.ui.test.junit4.v2.createComposeRule
import androidx.compose.ui.test.onNodeWithContentDescription
import androidx.compose.ui.test.onNodeWithTag
import androidx.compose.ui.test.onNodeWithText
import androidx.compose.ui.test.performClick
import androidx.compose.ui.test.performScrollTo
import androidx.compose.ui.unit.dp
import androidx.test.ext.junit.runners.AndroidJUnit4
import nz.fuelstride.core.model.GroceryItem
import nz.fuelstride.core.model.PriceEstimateBasis
import nz.fuelstride.design.FuelstrideTheme
import org.junit.Assert.assertEquals
import org.junit.Rule
import org.junit.Test
import org.junit.runner.RunWith
import org.robolectric.annotation.Config

@RunWith(AndroidJUnit4::class)
@Config(qualifiers = "w411dp-h891dp-xxhdpi")
class ShopSemanticsTest {
    @get:Rule
    val composeRule = createComposeRule()

    private val toggled = mutableListOf<GroceryItem>()

    private fun show(vararg items: GroceryItem) {
        val list = sampleList(items = items.toList())
        val state = ShopListState.Content(
            ShopListData(
                list = list,
                estimate = sampleEstimateResponse(totalCents = 8640, items = list.items),
                isStale = false,
                retailers = emptyList(),
                pendingSyncCount = 0,
                pendingItemIds = emptySet()
            )
        )
        composeRule.setContent {
            FuelstrideTheme(darkTheme = true, dynamicColor = false) {
                ShopContent(state, ShopCallbacks(toggleItem = { toggled += it }))
            }
        }
    }

    @Test
    fun `the total reads as one summary and is first for TalkBack`() {
        show(sampleItem())

        composeRule.onNodeWithTag(SHOP_TOTAL_TAG)
            .assert(SemanticsMatcher.expectValue(SemanticsProperties.IsTraversalGroup, true))
            .assert(SemanticsMatcher.expectValue(SemanticsProperties.TraversalIndex, -1f))
        composeRule.onNode(hasContentDescription("\$86.40", substring = true))
            .assert(hasContentDescription("Estimate from your prices", substring = true))
    }

    @Test
    fun `with everything ticked the total reads nothing left to buy`() {
        show(sampleItem(checked = true))

        composeRule.onNode(hasContentDescription("\$0.00", substring = true)).assertExists()
        composeRule.onNodeWithText("Estimated total · all ticked off").assertExists()
    }

    @Test
    fun `with no prices the total reads no estimate and names the unpriced items`() {
        val none = sampleEstimate(cents = 0, basis = PriceEstimateBasis.NONE, observedAt = null, retailer = null)
        val item = sampleItem(estimate = none)
        val list = sampleList(items = listOf(item))
        val state = ShopListState.Content(
            ShopListData(
                list = list,
                estimate = sampleEstimateResponse(totalCents = 0, items = list.items),
                isStale = false,
                retailers = emptyList(),
                pendingSyncCount = 0,
                pendingItemIds = emptySet()
            )
        )
        composeRule.setContent {
            FuelstrideTheme(darkTheme = true, dynamicColor = false) {
                ShopContent(state, ShopCallbacks())
            }
        }

        composeRule.onNodeWithText("No estimate yet").assertExists()
        composeRule.onNodeWithText("Not counted: 1 item has no price").assertExists()
        composeRule.onNodeWithText("1 item left").assertExists()
        composeRule.onNode(hasContentDescription("\$0.00", substring = true)).assertDoesNotExist()
    }

    @Test
    fun `rows, row actions and the cluster are at least 48dp and tick off`() {
        show(sampleItem(), sampleItem(id = SECOND_ITEM_ID, name = "Apples", checked = true))

        listOf("Pantry", "Price book", "Scan receipt", "Actions for Rolled oats").forEach { label ->
            composeRule.onNodeWithContentDescription(label).assertHeightIsAtLeast(48.dp)
        }
        composeRule.onNode(hasContentDescription("Apples", substring = true) and isRow()).assertIsOn()
        composeRule.onNode(hasContentDescription("Rolled oats, ", substring = true) and isRow())
            .performScrollTo()
            .assertHeightIsAtLeast(48.dp)
            .assertIsOff()
            .performClick()

        assertEquals(listOf("Rolled oats"), toggled.map { it.name })
    }

    private fun isRow(): SemanticsMatcher = SemanticsMatcher.keyIsDefined(SemanticsProperties.ToggleableState)
}
