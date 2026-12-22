package nz.fuelstride.design

import androidx.compose.foundation.layout.Column
import androidx.compose.runtime.CompositionLocalProvider
import androidx.compose.runtime.getValue
import androidx.compose.runtime.mutableFloatStateOf
import androidx.compose.runtime.mutableIntStateOf
import androidx.compose.runtime.mutableLongStateOf
import androidx.compose.runtime.mutableStateOf
import androidx.compose.runtime.setValue
import androidx.compose.ui.Modifier
import androidx.compose.ui.graphics.Color
import androidx.compose.ui.platform.LocalDensity
import androidx.compose.ui.semantics.ProgressBarRangeInfo
import androidx.compose.ui.semantics.Role as SemanticsRole
import androidx.compose.ui.semantics.SemanticsProperties
import androidx.compose.ui.test.SemanticsMatcher
import androidx.compose.ui.test.assertIsNotSelected
import androidx.compose.ui.test.assertIsOff
import androidx.compose.ui.test.assertIsOn
import androidx.compose.ui.test.assertIsSelected
import androidx.compose.ui.test.hasContentDescription
import androidx.compose.ui.test.hasText
import androidx.compose.ui.test.junit4.v2.createComposeRule
import androidx.compose.ui.test.onNodeWithContentDescription
import androidx.compose.ui.test.onNodeWithText
import androidx.compose.ui.test.performClick
import androidx.compose.ui.unit.Density
import androidx.test.ext.junit.runners.AndroidJUnit4
import org.junit.Assert.assertEquals
import org.junit.Assert.assertTrue
import org.junit.Rule
import org.junit.Test
import org.junit.runner.RunWith
import org.robolectric.annotation.Config
import org.robolectric.annotation.GraphicsMode

@RunWith(AndroidJUnit4::class)
@GraphicsMode(GraphicsMode.Mode.NATIVE)
@Config(qualifiers = "w411dp-h891dp-xxhdpi")
class DesignSystemV2Test {
    @get:Rule
    val composeRule = createComposeRule()

    @Test
    fun recipeCoverIsDeterministicForFiveFixedRecipes() {
        data class Expected(
            val id: String,
            val aisles: List<Aisle>,
            val layout: RecipeCoverLayout,
            val light: List<Long>,
            val dark: List<Long>
        )

        val cases = listOf(
            Expected(
                id = "porridge-with-berries",
                aisles = listOf(Aisle.Pantry, Aisle.DairyEggs, Aisle.Produce),
                layout = RecipeCoverLayout.OverlappingCircles,
                light = listOf(0xFF9A5B00, 0xFF8A6A2F, 0xFF1E7A3C),
                dark = listOf(0xFFFFB84D, 0xFFFFE0A6, 0xFF6EDB8A)
            ),
            Expected(
                id = "chicken-kumara-bowl",
                aisles = listOf(Aisle.MeatSeafood, Aisle.Produce, Aisle.Pantry),
                layout = RecipeCoverLayout.StackedArcs,
                light = listOf(0xFFA9432A, 0xFF1E7A3C, 0xFF9A5B00),
                dark = listOf(0xFFFF8E73, 0xFF6EDB8A, 0xFFFFB84D)
            ),
            Expected(
                id = "salmon-soba",
                aisles = listOf(Aisle.MeatSeafood, Aisle.Pantry, Aisle.Produce),
                layout = RecipeCoverLayout.StackedArcs,
                light = listOf(0xFFA9432A, 0xFF9A5B00, 0xFF1E7A3C),
                dark = listOf(0xFFFF8E73, 0xFFFFB84D, 0xFF6EDB8A)
            ),
            Expected(
                id = "tofu-stir-fry",
                aisles = listOf(Aisle.Produce, Aisle.Pantry, Aisle.Drinks),
                layout = RecipeCoverLayout.StackedArcs,
                light = listOf(0xFF1E7A3C, 0xFF9A5B00, 0xFF0E7490),
                dark = listOf(0xFF6EDB8A, 0xFFFFB84D, 0xFF67E8F9)
            ),
            Expected(
                id = "lentil-soup",
                aisles = listOf(Aisle.Pantry, Aisle.Produce, Aisle.DairyEggs),
                layout = RecipeCoverLayout.DiagonalBands,
                light = listOf(0xFF9A5B00, 0xFF1E7A3C, 0xFF8A6A2F),
                dark = listOf(0xFFFFB84D, 0xFF6EDB8A, 0xFFFFE0A6)
            )
        )
        cases.forEach { expected ->
            val light = recipeCoverArt(expected.id, expected.aisles, dark = false)
            assertEquals("${expected.id} light layout", expected.layout, light.layout)
            assertEquals("${expected.id} light colours", expected.light.map { Color(it) }, light.colours)
            val dark = recipeCoverArt(expected.id, expected.aisles, dark = true)
            assertEquals("${expected.id} dark layout", expected.layout, dark.layout)
            assertEquals("${expected.id} dark colours", expected.dark.map { Color(it) }, dark.colours)
            assertEquals(
                "${expected.id} hash is stable",
                recipeCoverArt(expected.id, expected.aisles, dark = false),
                recipeCoverArt(expected.id, expected.aisles, dark = false)
            )
        }
    }

    @Test
    fun rollingNumberShowsFinalValueImmediatelyWithReduceMotion() {
        composeRule.setContent {
            FuelstrideTheme(reduceMotion = true, reduceTransparency = true) {
                RollingNumber(
                    value = 2480L,
                    startFromZero = true,
                    formatter = { "%,d".format(it) }
                )
            }
        }
        composeRule.waitForIdle()
        composeRule.onNodeWithContentDescription("2,480").assertExists()
    }

    @Test
    fun rollingNumberSettlesOnNewValueAfterUpdate() {
        var value by mutableLongStateOf(100L)
        composeRule.setContent {
            FuelstrideTheme(reduceMotion = false, reduceTransparency = true) {
                RollingNumber(value = value, startFromZero = true, formatter = { "%,d".format(it) })
            }
        }
        composeRule.waitForIdle()
        composeRule.onNodeWithContentDescription("100").assertExists()
        composeRule.runOnIdle { value = 250L }
        composeRule.waitForIdle()
        composeRule.onNodeWithContentDescription("250").assertExists()
    }

    @Test
    fun rollingNumberHonoursReduceMotionWhileValueChanges() {
        var value by mutableLongStateOf(10L)
        composeRule.setContent {
            FuelstrideTheme(reduceMotion = true, reduceTransparency = true) {
                RollingNumber(value = value, formatter = { it.toString() })
            }
        }
        composeRule.waitForIdle()
        composeRule.onNodeWithContentDescription("10").assertExists()
        composeRule.runOnIdle { value = 99L }
        composeRule.waitForIdle()
        composeRule.onNodeWithContentDescription("99").assertExists()
    }

    @Test
    fun arcGaugeExposesSummaryAndProgressSemantics() {
        composeRule.setContent {
            FuelstrideTheme(reduceMotion = true, reduceTransparency = true) {
                ArcGauge(value = 72, label = "Readiness", startFromZero = true)
            }
        }
        composeRule.waitForIdle()
        val matcher = hasContentDescription("Readiness, 72 out of 100.") and
            SemanticsMatcher.expectValue(
                SemanticsProperties.ProgressBarRangeInfo,
                ProgressBarRangeInfo(0.72f, 0f..1f)
            )
        composeRule.onNode(matcher).assertExists()
    }

    @Test
    fun plateRingExposesTextSummary() {
        composeRule.setContent {
            FuelstrideTheme(reduceMotion = true, reduceTransparency = true) {
                PlateRing(kilojoules = 12480, proteinG = 165f, carbsG = 420f, fatG = 95f)
            }
        }
        composeRule.waitForIdle()
        composeRule.onNodeWithContentDescription(
            "Macros. Protein 165 grams, carbohydrate 420 grams, fat 95 grams. Energy 12,480 kilojoules."
        ).assertExists()
    }

    @Test
    fun ringExposesTextSummary() {
        composeRule.setContent {
            FuelstrideTheme(reduceMotion = true, reduceTransparency = true) {
                Ring(progress = 0.72f, label = "Daily energy", valueText = "72%", caption = "of target")
            }
        }
        composeRule.waitForIdle()
        composeRule.onNodeWithContentDescription("Daily energy, 72%, of target").assertExists()
    }

    @Test
    fun heroAndStatementStopGrowingAt130PercentWhileBodyScalesTo200() {
        var fontScale by mutableFloatStateOf(1.3f)
        composeRule.setContent {
            FuelstrideTheme(reduceMotion = true, reduceTransparency = true) {
                val density = LocalDensity.current
                CompositionLocalProvider(
                    LocalDensity provides Density(density.density, fontScale = fontScale)
                ) {
                    Column {
                        Text(text = "88", role = TextRole.Hero)
                        Text(text = "Hard day. Eat for it.", role = TextRole.Statement)
                        Text(text = "Body line", role = TextRole.BodyLarge)
                    }
                }
            }
        }
        composeRule.waitForIdle()
        val heroAt130 = composeRule.onNodeWithText("88").fetchSemanticsNode().size.height
        val statementAt130 = composeRule.onNodeWithText("Hard day. Eat for it.").fetchSemanticsNode().size.height
        val bodyAt130 = composeRule.onNodeWithText("Body line").fetchSemanticsNode().size.height
        composeRule.runOnIdle { fontScale = 2f }
        composeRule.waitForIdle()
        val heroAt200 = composeRule.onNodeWithText("88").fetchSemanticsNode().size.height
        val statementAt200 = composeRule.onNodeWithText("Hard day. Eat for it.").fetchSemanticsNode().size.height
        val bodyAt200 = composeRule.onNodeWithText("Body line").fetchSemanticsNode().size.height
        assertEquals("hero caps at 130%", heroAt130, heroAt200)
        assertEquals("statement caps at 130%", statementAt130, statementAt200)
        assertTrue("body grows at 200%", bodyAt200 > bodyAt130)
    }

    @Test
    fun floatingTabBarSelectsAndKeepsTalkBackLabelsForGlyphOnlyTabs() {
        var selected by mutableIntStateOf(0)
        composeRule.setContent {
            FuelstrideTheme(reduceMotion = true, reduceTransparency = true) {
                FloatingTabBar(
                    inset = false,
                    items = listOf(
                        FloatingTabItem("Today", Energy.Stride, TabGlyph.Today, selected == 0) { selected = 0 },
                        FloatingTabItem("Train", Energy.Stride, TabGlyph.Train, selected == 1) { selected = 1 },
                        FloatingTabItem("Fuel", Energy.Fuel, TabGlyph.Fuel, selected == 2) { selected = 2 },
                        FloatingTabItem("Shop", Energy.Fuel, TabGlyph.Shop, selected == 3) { selected = 3 },
                        FloatingTabItem("Coach", Energy.Dusk, TabGlyph.Coach, selected == 4) { selected = 4 }
                    )
                )
            }
        }
        composeRule.waitForIdle()
        val today = hasText("Today") and SemanticsMatcher.expectValue(SemanticsProperties.Role, SemanticsRole.Tab)
        val train = hasText("Train") and SemanticsMatcher.expectValue(SemanticsProperties.Role, SemanticsRole.Tab)
        composeRule.onNode(today).assertIsSelected()
        composeRule.onNode(train).assertIsNotSelected()
        listOf("Today", "Train", "Fuel", "Shop", "Coach").forEach { label ->
            composeRule.onNodeWithContentDescription(label).assertExists()
        }
        composeRule.onNode(train).performClick()
        composeRule.waitForIdle()
        composeRule.onNode(train).assertIsSelected()
        composeRule.onNode(today).assertIsNotSelected()
    }

    @Test
    fun floatingTabRailSelectsTabs() {
        var selected by mutableIntStateOf(0)
        composeRule.setContent {
            FuelstrideTheme(reduceMotion = true, reduceTransparency = true) {
                FloatingTabBar(
                    inset = false,
                    rail = true,
                    items = listOf(
                        FloatingTabItem("Today", Energy.Stride, TabGlyph.Today, selected == 0) { selected = 0 },
                        FloatingTabItem("Coach", Energy.Dusk, TabGlyph.Coach, selected == 1) { selected = 1 }
                    )
                )
            }
        }
        composeRule.waitForIdle()
        val coach = hasText("Coach") and SemanticsMatcher.expectValue(SemanticsProperties.Role, SemanticsRole.Tab)
        composeRule.onNode(coach).performClick()
        composeRule.waitForIdle()
        composeRule.onNode(coach).assertIsSelected()
    }

    @Test
    fun receiptRowTicksAndExposesState() {
        var checked by mutableStateOf(false)
        composeRule.setContent {
            FuelstrideTheme(reduceMotion = true, reduceTransparency = true) {
                ReceiptList {
                    ReceiptRow(
                        name = "Kūmara",
                        quantity = "1.2 kg",
                        price = "5.40",
                        checked = checked,
                        onCheckedChange = { checked = !checked }
                    )
                }
            }
        }
        composeRule.waitForIdle()
        val row = hasContentDescription("Kūmara, 1.2 kg, 5.40") and
            SemanticsMatcher.expectValue(SemanticsProperties.Role, SemanticsRole.Checkbox)
        composeRule.onNode(row).assertExists().assertIsOff()
        composeRule.onNode(row).performClick()
        composeRule.waitForIdle()
        composeRule.onNode(row).assertIsOn()
        composeRule.onNode(
            SemanticsMatcher.expectValue(SemanticsProperties.StateDescription, "Ticked") and
                hasContentDescription("Kūmara, 1.2 kg, 5.40")
        ).assertExists()
    }

    @Test
    fun energyFieldRendersContentWithReduceMotion() {
        composeRule.setContent {
            FuelstrideTheme(reduceMotion = true, reduceTransparency = true) {
                EnergyField(energy = Energy.Fuel, modifier = Modifier) {
                    Statement(text = "Hard day. Eat for it.", colorRole = Role.OnField)
                }
            }
        }
        composeRule.waitForIdle()
        composeRule.onNodeWithText("Hard day. Eat for it.").assertExists()
    }
}
