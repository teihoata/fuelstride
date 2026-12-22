package nz.fuelstride.design

import androidx.compose.foundation.layout.Box
import androidx.compose.foundation.layout.Column
import androidx.compose.foundation.layout.fillMaxSize
import androidx.compose.foundation.layout.width
import androidx.compose.runtime.CompositionLocalProvider
import androidx.compose.runtime.getValue
import androidx.compose.runtime.mutableFloatStateOf
import androidx.compose.runtime.mutableIntStateOf
import androidx.compose.runtime.mutableLongStateOf
import androidx.compose.runtime.mutableStateOf
import androidx.compose.runtime.setValue
import androidx.compose.ui.Alignment
import androidx.compose.ui.Modifier
import androidx.compose.ui.graphics.Color
import androidx.compose.ui.platform.LocalDensity
import androidx.compose.ui.platform.testTag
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
import androidx.compose.ui.test.onNodeWithTag
import androidx.compose.ui.test.onNodeWithText
import androidx.compose.ui.test.onRoot
import androidx.compose.ui.test.performClick
import androidx.compose.ui.unit.Density
import androidx.compose.ui.unit.dp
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
            val dark: List<Long>
        )

        val cases = listOf(
            Expected(
                id = "porridge-with-berries",
                aisles = listOf(Aisle.Pantry, Aisle.DairyEggs, Aisle.Produce),
                layout = RecipeCoverLayout.OverlappingCircles,
                dark = listOf(0xFFFFB84D, 0xFFFFE0A6, 0xFF6EDB8A)
            ),
            Expected(
                id = "chicken-kumara-bowl",
                aisles = listOf(Aisle.MeatSeafood, Aisle.Produce, Aisle.Pantry),
                layout = RecipeCoverLayout.StackedArcs,
                dark = listOf(0xFFFF8E73, 0xFF6EDB8A, 0xFFFFB84D)
            ),
            Expected(
                id = "salmon-soba",
                aisles = listOf(Aisle.MeatSeafood, Aisle.Pantry, Aisle.Produce),
                layout = RecipeCoverLayout.StackedArcs,
                dark = listOf(0xFFFF8E73, 0xFFFFB84D, 0xFF6EDB8A)
            ),
            Expected(
                id = "tofu-stir-fry",
                aisles = listOf(Aisle.Produce, Aisle.Pantry, Aisle.Drinks),
                layout = RecipeCoverLayout.StackedArcs,
                dark = listOf(0xFF6EDB8A, 0xFFFFB84D, 0xFF67E8F9)
            ),
            Expected(
                id = "lentil-soup",
                aisles = listOf(Aisle.Pantry, Aisle.Produce, Aisle.DairyEggs),
                layout = RecipeCoverLayout.DiagonalBands,
                dark = listOf(0xFFFFB84D, 0xFF6EDB8A, 0xFFFFE0A6)
            )
        )
        cases.forEach { expected ->
            val art = recipeCoverArt(expected.id, expected.aisles)
            assertEquals("${expected.id} layout", expected.layout, art.layout)
            // A cover is artwork: the bright (dark-scheme) aisle colours in both schemes.
            assertEquals("${expected.id} colours", expected.dark.map { Color(it) }, art.colours)
            assertEquals("${expected.id} hash is stable", art, recipeCoverArt(expected.id, expected.aisles))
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

    @Test
    fun statementBreaksOnlyBetweenSentencesAndStepsDownFirst() {
        fun measure(text: String, size: Float): Int = (text.length * size * 0.6f).toInt()
        val wide = breakStatementLines("Hard day. Eat for it.", 420, 40f, ::measure)
        assertEquals(listOf("Hard day.", "Eat for it."), wide.lines)
        assertEquals(40f, wide.fontSizeSp)

        val narrow = breakStatementLines("Hard day. Eat for it.", 150, 40f, ::measure)
        assertEquals(listOf("Hard day.", "Eat for it."), narrow.lines)
        assertTrue("steps down before breaking inside a sentence", narrow.fontSizeSp < 40f)

        val scaled = breakStatementLines("Easy day. Keep it easy.", 300, 52f, ::measure)
        assertEquals(listOf("Easy day.", "Keep it easy."), scaled.lines)
        assertTrue(scaled.fontSizeSp < 52f)

        val wrapped = breakStatementLines("Long run tomorrow morning before work. Rest.", 190, 40f, ::measure)
        val wrappedFirstSentence = wrapped.lines.takeWhile { it.trim() != "Long run tomorrow morning before work." }
        if (wrapped.lines.size > 2) {
            assertTrue(
                "no single word alone on an inside-sentence wrap",
                wrapped.lines.take(wrapped.lines.size - 1).none { it.trim().split(" ").size == 1 }
            )
        }
        assertTrue(wrappedFirstSentence.size <= wrapped.lines.size)
    }

    @Test
    fun oneLongSentenceTakesTwoBalancedLinesBeforeItStepsDown() {
        fun measure(text: String, size: Float): Int = (text.length * size * 0.6f).toInt()
        val balanced = breakStatementLines("Ask me about your week.", 360, 40f, ::measure)
        assertEquals(listOf("Ask me about", "your week."), balanced.lines)
        assertEquals(40f, balanced.fontSizeSp)

        val tight = breakStatementLines("Ask me about your week.", 200, 40f, ::measure)
        assertEquals(2, tight.lines.size)
        assertTrue("steps down when two lines do not fit", tight.fontSizeSp < 40f)

        val short = breakStatementLines("Rest well today.", 200, 40f, ::measure)
        assertEquals("never one word alone", listOf("Rest well today."), short.lines)
    }

    @Test
    fun statementRendersAt100Percent130PercentAndNarrowWidth() {
        var fontScale by mutableFloatStateOf(1f)
        var width by mutableFloatStateOf(380f)
        composeRule.setContent {
            FuelstrideTheme(reduceMotion = true, reduceTransparency = true) {
                val density = LocalDensity.current
                CompositionLocalProvider(
                    LocalDensity provides Density(density.density, fontScale = fontScale)
                ) {
                    Column(modifier = Modifier.width(width.dp)) {
                        Statement(text = "Hard day. Eat for it.")
                        Statement(text = "Rest. Ok.")
                    }
                }
            }
        }
        composeRule.waitForIdle()
        val density = composeRule.density.density
        val lineHeight40Px = 42f * density
        val longAt100 = composeRule.onNodeWithText("Hard day. Eat for it.").fetchSemanticsNode().size.height
        assertTrue(
            "100% takes two sentence lines",
            longAt100 in (lineHeight40Px * 1.8f).toInt()..(lineHeight40Px * 2.35f).toInt()
        )
        val shortAt100 = composeRule.onNodeWithText("Rest. Ok.").fetchSemanticsNode().size.height
        assertTrue(
            "short statement takes two sentence lines at 100%",
            shortAt100 in (lineHeight40Px * 1.8f).toInt()..(lineHeight40Px * 2.35f).toInt()
        )

        composeRule.runOnIdle { fontScale = 2f }
        composeRule.waitForIdle()
        val capped = lineHeight40Px * 1.3f
        val shortAt130 = composeRule.onNodeWithText("Rest. Ok.").fetchSemanticsNode().size.height
        assertTrue(
            "200% scale is capped at 130%",
            shortAt130 in (capped * 1.8f).toInt()..(capped * 2.35f).toInt()
        )
        val longAt130 = composeRule.onNodeWithText("Hard day. Eat for it.").fetchSemanticsNode().size.height
        assertTrue(
            "at 130% the long sentence keeps two lines and does not overflow three lines",
            longAt130 in (lineHeight40Px * 1.8f).toInt()..(capped * 2.35f).toInt()
        )

        composeRule.runOnIdle {
            fontScale = 1f
            width = 170f
        }
        composeRule.waitForIdle()
        val narrow = composeRule.onNodeWithText("Hard day. Eat for it.").fetchSemanticsNode().size.height
        assertTrue("narrow width steps the size down and keeps two lines", narrow < (lineHeight40Px * 1.9f).toInt())
    }

    @Test
    fun bubbleGradientsMeetWhiteTextContrast() {
        fun contrast(first: Color, second: Color): Float {
            fun lum(color: Color): Float {
                fun channel(value: Float): Float =
                    if (value <= 0.03928f) value / 12.92f else Math.pow((value + 0.055) / 1.055, 2.4).toFloat()
                return 0.2126f * channel(color.red) + 0.7152f * channel(color.green) + 0.0722f * channel(color.blue)
            }
            val lighter = maxOf(lum(first), lum(second))
            val darker = minOf(lum(first), lum(second))
            return (lighter + 0.05f) / (darker + 0.05f)
        }
        listOf(false, true).forEach { dark ->
            val duskStops = GeneratedTokens.Fields.dusk.stops(dark)
            val dusk = bubbleGradientColours(Energy.Dusk, dark)
            assertEquals(listOf(duskStops[1], duskStops[2]), dusk)
            dusk.forEach { colour ->
                assertTrue("white on Dusk ${if (dark) "dark" else "light"}", contrast(Color.White, colour) >= 4.5f)
            }
            listOf(Energy.Stride, Energy.Fuel).forEach { energy ->
                bubbleGradientColours(energy, dark).forEach { colour ->
                    assertTrue(
                        "white on $energy ${if (dark) "dark" else "light"}",
                        contrast(Color.White, colour) >= 4.5f
                    )
                }
            }
        }
    }

    @Test
    fun energyTileShrinksTheNumberThenGrowsFor11200kJAt200Percent() {
        var fontScale by mutableFloatStateOf(1f)
        composeRule.setContent {
            FuelstrideTheme(reduceMotion = true, reduceTransparency = true) {
                val density = LocalDensity.current
                CompositionLocalProvider(
                    LocalDensity provides Density(density.density, fontScale = fontScale)
                ) {
                    EnergyTile(
                        eyebrow = "Fuel",
                        value = "11,200",
                        unit = "kJ",
                        line = "Next: lunch at 12:30",
                        actionLabel = "Open",
                        onAction = {},
                        energy = Energy.Fuel
                    )
                }
            }
        }
        composeRule.waitForIdle()
        val unit = composeRule.onNodeWithText("kJ", useUnmergedTree = true)
        unit.assertExists()
        val unitHeightDp = unit.fetchSemanticsNode().size.height / composeRule.density.density
        assertTrue("unit stays on one line at 100%", unitHeightDp < 30f)
        val widthAt100 = composeRule.onNodeWithTag(ENERGY_TILE_TAG).fetchSemanticsNode().size.width /
            composeRule.density.density
        assertTrue("100% tile is 156dp wide", widthAt100 in 155f..157f)

        composeRule.runOnIdle { fontScale = 2f }
        composeRule.waitForIdle()
        val unitHeightAt200Dp = unit.fetchSemanticsNode().size.height / composeRule.density.density
        assertTrue("unit stays on one line at 200%", unitHeightAt200Dp < 52f)
        val widthAt200 = composeRule.onNodeWithTag(ENERGY_TILE_TAG).fetchSemanticsNode().size.width /
            composeRule.density.density
        assertTrue("tile grows after the number reaches its floor", widthAt200 > 157f)
    }

    @Test
    fun floatingTabBarStaysSixteenDpFromBothEdgesForEverySelectedTab() {
        var selected by mutableIntStateOf(0)
        composeRule.setContent {
            FuelstrideTheme(reduceMotion = true, reduceTransparency = true) {
                Box(modifier = Modifier.fillMaxSize()) {
                    FloatingTabBar(
                        modifier = Modifier.align(Alignment.BottomCenter),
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
        }
        composeRule.waitForIdle()
        val root = composeRule.onRoot().fetchSemanticsNode().boundsInRoot
        val inset = 16.dp.value * composeRule.density.density
        val labels = listOf("Today", "Train", "Fuel", "Shop", "Coach")
        labels.forEachIndexed { index, label ->
            val tab = hasText(label) and SemanticsMatcher.expectValue(SemanticsProperties.Role, SemanticsRole.Tab)
            composeRule.onNode(tab).performClick()
            composeRule.waitForIdle()
            val bar = composeRule.onNodeWithTag(FLOATING_TAB_BAR_TAG).fetchSemanticsNode().boundsInRoot
            assertTrue("$label selected: left ${bar.left} vs ${root.left + inset}", bar.left >= root.left + inset - 1f)
            assertTrue(
                "$label selected: right ${bar.right} vs ${root.right - inset}",
                bar.right <= root.right - inset + 1f
            )
        }
    }
}
