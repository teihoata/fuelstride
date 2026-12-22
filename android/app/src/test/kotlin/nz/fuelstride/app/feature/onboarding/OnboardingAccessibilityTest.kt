package nz.fuelstride.app.feature.onboarding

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
import androidx.compose.ui.unit.dp
import androidx.test.ext.junit.runners.AndroidJUnit4
import nz.fuelstride.design.FuelstrideTheme
import org.junit.Rule
import org.junit.Test
import org.junit.runner.RunWith
import org.robolectric.annotation.Config

@RunWith(AndroidJUnit4::class)
@Config(qualifiers = "w411dp-h891dp-xxhdpi", sdk = [36])
class OnboardingAccessibilityTest {
    @get:Rule
    val composeRule = createComposeRule()

    @Test
    fun theQuestionReadsFirstWithProgressAndABigBackButton() {
        composeRule.setContent {
            FuelstrideTheme(darkTheme = false, dynamicColor = false) {
                FirstSyncScreen(
                    state = FirstSyncUiState(phase = SyncUiPhase.Running(0.65f, "Uploading your workouts")),
                    onRetry = {},
                    onSkip = {},
                    onContinue = {},
                    onBack = {}
                )
            }
        }

        composeRule.onNode(
            hasText("Getting your data ready.") and
                hasAnyAncestor(SemanticsMatcher.expectValue(SemanticsProperties.TraversalIndex, -1f)),
            useUnmergedTree = true
        ).assertExists()
        composeRule.onNodeWithContentDescription(
            "Step ${OnboardingStep.FIRST_SYNC.ordinal + 1} of ${OnboardingStep.entries.size}"
        )
            .assertExists()
        composeRule.onNodeWithContentDescription("Sync progress, 65 out of 100.").assertExists()
        composeRule.onNodeWithContentDescription("Back")
            .assertWidthIsAtLeast(48.dp)
            .assertHeightIsAtLeast(48.dp)
    }
}
