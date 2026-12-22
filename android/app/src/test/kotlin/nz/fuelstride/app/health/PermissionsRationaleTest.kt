package nz.fuelstride.app.health

import androidx.compose.ui.test.junit4.v2.createAndroidComposeRule
import androidx.compose.ui.test.onNodeWithText
import androidx.test.ext.junit.runners.AndroidJUnit4
import org.junit.Rule
import org.junit.Test
import org.junit.runner.RunWith
import org.robolectric.annotation.Config

@RunWith(AndroidJUnit4::class)
@Config(sdk = [36], qualifiers = "w411dp-h891dp-xxhdpi")
class PermissionsRationaleTest {
    @get:Rule
    val composeRule = createAndroidComposeRule<PermissionsRationaleActivity>()

    @Test
    fun explainsTheHealthConnectReadsAndLinksThePrivacyPolicy() {
        composeRule.onNodeWithText("Health Connect permissions").assertExists()
        composeRule.onNodeWithText("Read the privacy policy").assertExists()
    }
}
