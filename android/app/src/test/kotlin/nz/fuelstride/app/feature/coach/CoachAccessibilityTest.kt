package nz.fuelstride.app.feature.coach

import androidx.compose.ui.semantics.SemanticsProperties
import androidx.compose.ui.test.SemanticsMatcher
import androidx.compose.ui.test.assert
import androidx.compose.ui.test.assertHeightIsAtLeast
import androidx.compose.ui.test.assertWidthIsAtLeast
import androidx.compose.ui.test.hasAnyAncestor
import androidx.compose.ui.test.hasText
import androidx.compose.ui.test.junit4.v2.createComposeRule
import androidx.compose.ui.test.onNodeWithContentDescription
import androidx.compose.ui.test.onNodeWithText
import androidx.compose.ui.test.performClick
import androidx.compose.ui.unit.dp
import androidx.test.ext.junit.runners.AndroidJUnit4
import nz.fuelstride.design.FuelstrideTheme
import org.junit.Assert.assertEquals
import org.junit.Rule
import org.junit.Test
import org.junit.runner.RunWith
import org.robolectric.annotation.Config

@RunWith(AndroidJUnit4::class)
@Config(qualifiers = "w411dp-h891dp-xxhdpi", sdk = [36])
class CoachAccessibilityTest {
    @get:Rule
    val composeRule = createComposeRule()

    private var input = ""

    @Test
    fun emptyThreadReadsItsStatementFirst() {
        setEmptyThread()

        composeRule.onNode(
            hasText(CoachCopy.EMPTY_TITLE) and
                hasAnyAncestor(SemanticsMatcher.expectValue(SemanticsProperties.TraversalIndex, -1f)),
            useUnmergedTree = true
        ).assertExists()
    }

    @Test
    fun suggestionFillsTheComposerAndIsBigEnoughToTap() {
        setEmptyThread()

        composeRule.onNodeWithText(CoachCopy.SUGGESTIONS.first())
            .assertHeightIsAtLeast(48.dp)
            .performClick()
        assertEquals(CoachCopy.SUGGESTIONS.first(), input)
        composeRule.onNodeWithContentDescription(CoachCopy.SEND_LABEL)
            .assertWidthIsAtLeast(48.dp)
        composeRule.onNodeWithContentDescription(CoachCopy.INPUT_LABEL)
            .assert(SemanticsMatcher.keyIsDefined(SemanticsProperties.EditableText))
            .assertHeightIsAtLeast(48.dp)
    }

    private fun setEmptyThread() {
        composeRule.setContent {
            FuelstrideTheme(darkTheme = false, dynamicColor = false) {
                CoachContent(
                    state = CoachUiState(screen = CoachScreenState.Empty),
                    onInputChange = { input = it },
                    onSend = {},
                    onRetry = {},
                    onAccept = {},
                    onReject = {},
                    onRefresh = {}
                )
            }
        }
    }
}
