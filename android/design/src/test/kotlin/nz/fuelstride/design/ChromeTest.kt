package nz.fuelstride.design

import androidx.compose.foundation.layout.Box
import androidx.compose.foundation.layout.Column
import androidx.compose.foundation.layout.fillMaxSize
import androidx.compose.foundation.layout.fillMaxWidth
import androidx.compose.foundation.lazy.LazyColumn
import androidx.compose.foundation.lazy.items
import androidx.compose.runtime.CompositionLocalProvider
import androidx.compose.runtime.getValue
import androidx.compose.runtime.mutableFloatStateOf
import androidx.compose.runtime.mutableIntStateOf
import androidx.compose.runtime.setValue
import androidx.compose.ui.Modifier
import androidx.compose.ui.input.nestedscroll.nestedScroll
import androidx.compose.ui.platform.LocalDensity
import androidx.compose.ui.platform.testTag
import androidx.compose.ui.semantics.Role as SemanticsRole
import androidx.compose.ui.semantics.SemanticsProperties
import androidx.compose.ui.test.SemanticsMatcher
import androidx.compose.ui.test.assertHeightIsAtLeast
import androidx.compose.ui.test.assertIsNotSelected
import androidx.compose.ui.test.assertIsSelected
import androidx.compose.ui.test.assertWidthIsAtLeast
import androidx.compose.ui.test.hasText
import androidx.compose.ui.test.isHeading
import androidx.compose.ui.test.junit4.v2.createComposeRule
import androidx.compose.ui.test.onNodeWithContentDescription
import androidx.compose.ui.test.onNodeWithTag
import androidx.compose.ui.test.performClick
import androidx.compose.ui.test.performTouchInput
import androidx.compose.ui.test.swipeUp
import androidx.compose.ui.unit.Density
import androidx.compose.ui.unit.dp
import androidx.test.ext.junit.runners.AndroidJUnit4
import org.junit.Assert.assertTrue
import org.junit.Rule
import org.junit.Test
import org.junit.runner.RunWith
import org.robolectric.annotation.Config

@RunWith(AndroidJUnit4::class)
@Config(qualifiers = "w411dp-h891dp-xxhdpi")
class ChromeTest {
    @get:Rule
    val composeRule = createComposeRule()

    private fun tab(label: String): SemanticsMatcher =
        hasText(label) and SemanticsMatcher.expectValue(SemanticsProperties.Role, SemanticsRole.Tab)

    @Test
    fun tabBarExposesRoleLabelAndSelectedStateAndChangesSelection() {
        var selected by mutableIntStateOf(0)
        composeRule.setContent {
            FuelstrideTheme(
                settings = ThemeSettings(appearance = Appearance.Light, dynamicColor = false),
                reduceMotion = true,
                reduceTransparency = true
            ) {
                GlassTabBar(
                    items = listOf(
                        TabBarItem("Today", FuelstrideSymbols.TabToday, selected == 0) { selected = 0 },
                        TabBarItem("Train", FuelstrideSymbols.TabTrain, selected == 1) { selected = 1 },
                        TabBarItem("Fuel", FuelstrideSymbols.TabFuel, selected == 2) { selected = 2 },
                        TabBarItem("Shop", FuelstrideSymbols.TabShop, selected == 3) { selected = 3 },
                        TabBarItem("Coach", FuelstrideSymbols.TabCoach, selected == 4) { selected = 4 }
                    )
                )
            }
        }
        composeRule.onNode(tab("Today")).assertIsSelected()
        composeRule.onNode(tab("Train")).assertIsNotSelected()
        composeRule.onNode(tab("Train")).performClick()
        composeRule.waitForIdle()
        composeRule.onNode(tab("Train")).assertIsSelected()
        composeRule.onNode(tab("Today")).assertIsNotSelected()
    }

    @Test
    fun tabBarItemsMeetTouchTargetMinimumAtNormalAndLargeFont() {
        var fontScale by mutableFloatStateOf(1f)
        composeRule.setContent {
            val density = LocalDensity.current
            FuelstrideTheme(
                settings = ThemeSettings(appearance = Appearance.Light, dynamicColor = false),
                reduceMotion = true,
                reduceTransparency = true
            ) {
                CompositionLocalProvider(
                    LocalDensity provides Density(density = density.density, fontScale = fontScale)
                ) {
                    GlassTabBar(
                        items = listOf(
                            TabBarItem("Today", FuelstrideSymbols.TabToday, true) {},
                            TabBarItem("Train", FuelstrideSymbols.TabTrain, false) {},
                            TabBarItem("Fuel", FuelstrideSymbols.TabFuel, false) {},
                            TabBarItem("Shop", FuelstrideSymbols.TabShop, false) {},
                            TabBarItem("Coach", FuelstrideSymbols.TabCoach, false) {}
                        )
                    )
                }
            }
        }
        listOf(1f, 2f).forEach { scale ->
            composeRule.runOnIdle { fontScale = scale }
            composeRule.waitForIdle()
            listOf("Today", "Train", "Fuel", "Shop", "Coach").forEach { label ->
                composeRule.onNode(tab(label))
                    .assertHeightIsAtLeast(48.dp)
                    .assertWidthIsAtLeast(48.dp)
            }
        }
    }

    @Test
    fun topBarExposesHeadingAndAction() {
        var clicked = false
        composeRule.setContent {
            FuelstrideTheme(
                settings = ThemeSettings(appearance = Appearance.Light, dynamicColor = false),
                reduceMotion = true,
                reduceTransparency = true
            ) {
                Box(modifier = Modifier.fillMaxSize()) {
                    GlassTopBar(
                        title = "Today",
                        modifier = Modifier.fillMaxWidth(),
                        actions = {
                            IconButton(
                                symbol = FuelstrideSymbols.Settings,
                                contentDescription = "Settings",
                                onClick = { clicked = true }
                            )
                        }
                    )
                }
            }
        }
        composeRule.onNode(hasText("Today") and isHeading()).assertExists()
        composeRule.onNodeWithContentDescription("Settings").performClick()
        composeRule.waitForIdle()
        assertTrue(clicked)
    }

    @Test
    fun topBarCollapsesWhenContentScrolls() {
        lateinit var state: GlassTopBarState
        composeRule.setContent {
            FuelstrideTheme(
                settings = ThemeSettings(appearance = Appearance.Light, dynamicColor = false),
                reduceMotion = true,
                reduceTransparency = true
            ) {
                state = rememberGlassTopBarState()
                Box(
                    modifier = Modifier
                        .fillMaxSize()
                        .nestedScroll(state.nestedScrollConnection)
                ) {
                    Column(modifier = Modifier.fillMaxSize()) {
                        GlassTopBar(title = "Today", state = state)
                        LazyColumn(
                            modifier = Modifier
                                .weight(1f)
                                .testTag("list")
                        ) {
                            items((0 until 60).map { "Item $it" }) { item ->
                                Text(text = item, modifier = Modifier.fillMaxWidth())
                            }
                        }
                    }
                }
            }
        }
        composeRule.waitForIdle()
        assertTrue(state.collapsedFraction == 0f)
        repeat(3) {
            composeRule.onNodeWithTag("list").performTouchInput { swipeUp() }
            composeRule.waitForIdle()
        }
        assertTrue(state.collapsedFraction > 0.5f)
    }
}
