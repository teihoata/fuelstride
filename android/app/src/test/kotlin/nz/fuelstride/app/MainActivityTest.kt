package nz.fuelstride.app

import androidx.compose.ui.test.junit4.v2.createAndroidComposeRule
import androidx.compose.ui.test.onAllNodesWithText
import androidx.compose.ui.test.onFirst
import androidx.test.ext.junit.runners.AndroidJUnit4
import org.junit.Rule
import org.junit.Test
import org.junit.runner.RunWith
import org.robolectric.annotation.Config

@RunWith(AndroidJUnit4::class)
@Config(qualifiers = "w411dp-h891dp-xxhdpi", application = TestFuelstrideApplication::class)
class MainActivityTest {
    @get:Rule
    val composeRule = createAndroidComposeRule<MainActivity>()

    @Test
    fun startsOnTheFiveTabShell() {
        composeRule.waitForIdle()
        listOf("Today", "Train", "Fuel", "Shop", "Coach").forEach { label ->
            composeRule.onAllNodesWithText(label).onFirst().assertExists()
        }
    }
}
