package nz.fuelstride.app.feature.settings

import androidx.compose.ui.semantics.SemanticsProperties
import androidx.compose.ui.test.SemanticsMatcher
import androidx.compose.ui.test.assert
import androidx.compose.ui.test.assertHeightIsAtLeast
import androidx.compose.ui.test.assertIsSelected
import androidx.compose.ui.test.hasText
import androidx.compose.ui.test.isHeading
import androidx.compose.ui.test.junit4.v2.createComposeRule
import androidx.compose.ui.test.onNodeWithContentDescription
import androidx.compose.ui.test.onNodeWithText
import androidx.compose.ui.test.performClick
import androidx.compose.ui.test.performScrollTo
import androidx.compose.ui.unit.dp
import androidx.test.ext.junit.runners.AndroidJUnit4
import nz.fuelstride.design.FuelstrideTheme
import nz.fuelstride.design.GeneratedTokens
import nz.fuelstride.design.ThemeSettings
import org.junit.Assert.assertEquals
import org.junit.Rule
import org.junit.Test
import org.junit.runner.RunWith
import org.robolectric.annotation.Config

@RunWith(AndroidJUnit4::class)
@Config(qualifiers = "w411dp-h891dp-xxhdpi", sdk = [36])
class SettingsAccessibilityTest {
    @get:Rule
    val composeRule = createComposeRule()

    @Test
    fun appearanceSwatchesAreLabelledSelectableAndTheTitleReadsFirst() {
        var chosen: GeneratedTokens.Seed? = null
        composeRule.setContent {
            FuelstrideTheme(darkTheme = false, dynamicColor = false) {
                AppearanceScreen(
                    state = AppearanceUiState(
                        theme = ThemeSettings(seed = GeneratedTokens.Seed.EMBER),
                        loading = false
                    ),
                    actions = AppearanceActions(onSeedChange = { chosen = it })
                )
            }
        }

        composeRule.onNode(hasText("Appearance") and isHeading())
            .assert(SemanticsMatcher.expectValue(SemanticsProperties.TraversalIndex, -1f))
        composeRule.onNodeWithContentDescription("Preview of Today in your colours").assertExists()
        // An ember seed saved earlier looks like gold, so gold shows as chosen.
        composeRule.onNodeWithText("Gold").performScrollTo().assertIsSelected()
        composeRule.onNodeWithText("Ocean").performScrollTo().assertHeightIsAtLeast(48.dp).performClick()
        assertEquals(GeneratedTokens.Seed.OCEAN, chosen)
    }

    @Test
    fun themeAndEnergyChoicesAreAtLeast48Dp() {
        composeRule.setContent {
            FuelstrideTheme(darkTheme = false, dynamicColor = false) {
                AppearanceScreen(
                    state = AppearanceUiState(theme = ThemeSettings(), loading = false)
                )
            }
        }
        listOf("System", "Light", "Dark", "kJ", "kcal").forEach { label ->
            composeRule.onNodeWithText(label).performScrollTo().assertHeightIsAtLeast(48.dp)
        }
    }
}
