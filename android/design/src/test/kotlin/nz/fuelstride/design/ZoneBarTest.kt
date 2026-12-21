package nz.fuelstride.design

import androidx.compose.ui.test.assertCountEquals
import androidx.compose.ui.test.junit4.v2.createComposeRule
import androidx.compose.ui.test.onAllNodesWithTag
import androidx.compose.ui.test.onAllNodesWithText
import androidx.compose.ui.test.onNodeWithContentDescription
import androidx.compose.ui.test.onNodeWithTag
import androidx.compose.ui.test.onNodeWithText
import androidx.test.ext.junit.runners.AndroidJUnit4
import org.junit.Rule
import org.junit.Test
import org.junit.runner.RunWith
import org.robolectric.annotation.Config
import org.robolectric.annotation.GraphicsMode

@RunWith(AndroidJUnit4::class)
@GraphicsMode(GraphicsMode.Mode.NATIVE)
@Config(qualifiers = "w411dp-h891dp-xxhdpi")
class ZoneBarTest {
    @get:Rule
    val composeRule = createComposeRule()

    private fun show(zoneSeconds: List<Float>) {
        composeRule.setContent {
            FuelstrideTheme(
                settings = ThemeSettings(appearance = Appearance.Light, dynamicColor = false),
                reduceMotion = true,
                reduceTransparency = true
            ) {
                ZoneBar(zoneSeconds = zoneSeconds)
            }
        }
        composeRule.waitForIdle()
    }

    private fun assertLabelsShowZeroPercent() {
        (1..5).forEach { index ->
            composeRule.onNodeWithText("Z$index", useUnmergedTree = true).assertExists()
        }
        composeRule.onAllNodesWithText("0%", useUnmergedTree = true).assertCountEquals(5)
    }

    @Test
    fun normalDistributionShowsEveryZone() {
        show(listOf(300f, 900f, 600f, 240f, 60f))
        composeRule.onNodeWithContentDescription(
            "Heart rate zones. Zone 1 14 percent, Zone 2 43 percent, Zone 3 29 percent, " +
                "Zone 4 11 percent, Zone 5 3 percent."
        ).assertExists()
        composeRule.onNodeWithText("Z1", useUnmergedTree = true).assertExists()
        composeRule.onNodeWithText("14%", useUnmergedTree = true).assertExists()
        composeRule.onNodeWithText("43%", useUnmergedTree = true).assertExists()
        composeRule.onAllNodesWithTag("zone-segment", useUnmergedTree = true).assertCountEquals(5)
    }

    @Test
    fun zeroInOneZoneDrawsNoSegmentAndStillShowsItsLabel() {
        show(listOf(300f, 0f, 600f, 240f, 60f))
        composeRule.onNodeWithContentDescription(
            "Heart rate zones. Zone 1 25 percent, Zone 2 0 percent, Zone 3 50 percent, " +
                "Zone 4 20 percent, Zone 5 5 percent."
        ).assertExists()
        composeRule.onNodeWithText("Z2", useUnmergedTree = true).assertExists()
        composeRule.onNodeWithText("0%", useUnmergedTree = true).assertExists()
        composeRule.onAllNodesWithTag("zone-segment", useUnmergedTree = true).assertCountEquals(4)
    }

    @Test
    fun zeroInAllZonesShowsEmptyTrackAndZeroPercentLabels() {
        show(listOf(0f, 0f, 0f, 0f, 0f))
        composeRule.onNodeWithContentDescription(
            "Heart rate zones. Zone 1 0 percent, Zone 2 0 percent, Zone 3 0 percent, " +
                "Zone 4 0 percent, Zone 5 0 percent."
        ).assertExists()
        assertLabelsShowZeroPercent()
        composeRule.onNodeWithTag("zone-track", useUnmergedTree = true).assertExists()
        composeRule.onAllNodesWithTag("zone-segment", useUnmergedTree = true).assertCountEquals(0)
    }

    @Test
    fun negativeAndNaNZoneSecondsTreatAsZero() {
        show(listOf(-10f, Float.NaN, 300f, 0f, 300f))
        composeRule.onNodeWithContentDescription(
            "Heart rate zones. Zone 1 0 percent, Zone 2 0 percent, Zone 3 50 percent, " +
                "Zone 4 0 percent, Zone 5 50 percent."
        ).assertExists()
        composeRule.onAllNodesWithTag("zone-segment", useUnmergedTree = true).assertCountEquals(2)
    }
}
