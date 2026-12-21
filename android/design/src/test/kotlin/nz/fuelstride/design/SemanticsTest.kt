package nz.fuelstride.design

import androidx.compose.runtime.mutableIntStateOf
import androidx.compose.ui.test.hasContentDescription
import androidx.compose.ui.test.isDialog
import androidx.compose.ui.test.junit4.v2.createComposeRule
import androidx.compose.ui.test.onAllNodesWithContentDescription
import androidx.compose.ui.test.onFirst
import androidx.compose.ui.test.onNodeWithContentDescription
import androidx.compose.ui.test.onNodeWithText
import androidx.compose.ui.test.performClick
import androidx.test.ext.junit.runners.AndroidJUnit4
import org.junit.Rule
import org.junit.Test
import org.junit.runner.RunWith
import org.robolectric.annotation.Config
import org.robolectric.annotation.GraphicsMode

@RunWith(AndroidJUnit4::class)
@GraphicsMode(GraphicsMode.Mode.NATIVE)
@Config(qualifiers = "w411dp-h891dp-xxhdpi")
class SemanticsTest {
    @get:Rule
    val composeRule = createComposeRule()

    @Test
    fun everyComponentExposesTalkBackSemantics() {
        val selected = mutableIntStateOf(0)
        composeRule.setContent {
            ComponentCaseFrame(
                case = componentCases[selected.intValue],
                dark = false,
                fontScale = 1f
            )
        }
        componentCases.forEachIndexed { index, case ->
            composeRule.runOnIdle { selected.intValue = index }
            composeRule.waitForIdle()
            composeRule.onNode(case.semantics, useUnmergedTree = true)
                .assertExists("${case.name} should expose TalkBack semantics")
        }
    }

    @Test
    fun sheetExposesDialogAndTitleSemantics() {
        composeRule.setContent {
            FuelstrideTheme(
                settings = ThemeSettings(appearance = Appearance.Light, dynamicColor = false),
                reduceMotion = true,
                reduceTransparency = true
            ) {
                Sheet(
                    visible = true,
                    onDismissRequest = {},
                    title = "Plan a meal"
                ) {
                    Text(text = "Sheet body", role = TextRole.BodyMedium)
                }
            }
        }
        composeRule.waitForIdle()
        composeRule.onNode(isDialog()).assertExists()
        composeRule.onNodeWithText("Plan a meal").assertExists()
        composeRule.onAllNodesWithContentDescription("Close sheet").onFirst().assertExists()
    }

    @Test
    fun datePickerOpensPlatformDialog() {
        composeRule.setContent {
            FuelstrideTheme(
                settings = ThemeSettings(appearance = Appearance.Light, dynamicColor = false),
                reduceMotion = true,
                reduceTransparency = true
            ) {
                DatePicker(
                    selectedDateMillis = 1797811200000L,
                    onDateSelected = {},
                    label = "Plan start"
                )
            }
        }
        composeRule.onNodeWithContentDescription("Plan start, 21/12/2026").performClick()
        composeRule.waitForIdle()
        composeRule.onNode(isDialog()).assertExists()
        composeRule.onNodeWithText("OK").assertExists()
        composeRule.onNodeWithText("Cancel").assertExists()
    }

    @Test
    fun switchHasToggleSemantics() {
        composeRule.setContent {
            ComponentCaseFrame(
                case = componentCases.first { it.name == "switch" },
                dark = false,
                fontScale = 1f
            )
        }
        composeRule.onNode(hasContentDescription("Include snacks. Adds morning and afternoon snacks"))
            .assertExists()
    }
}
