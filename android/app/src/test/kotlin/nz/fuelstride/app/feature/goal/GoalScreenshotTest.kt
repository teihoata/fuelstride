@file:Suppress("MagicNumber")

package nz.fuelstride.app.feature.goal

import androidx.compose.runtime.Composable
import androidx.compose.runtime.getValue
import androidx.compose.runtime.mutableStateOf
import androidx.compose.runtime.setValue
import androidx.compose.ui.test.junit4.v2.createComposeRule
import androidx.compose.ui.test.onRoot
import androidx.test.ext.junit.runners.AndroidJUnit4
import com.github.takahirom.roborazzi.captureRoboImage
import nz.fuelstride.app.feature.onboarding.goalFormState
import nz.fuelstride.app.feature.train.SampleData
import nz.fuelstride.core.model.GoalKind
import nz.fuelstride.design.FuelstrideTheme
import org.junit.Rule
import org.junit.Test
import org.junit.runner.RunWith
import org.robolectric.RuntimeEnvironment
import org.robolectric.annotation.Config
import org.robolectric.annotation.GraphicsMode

@RunWith(AndroidJUnit4::class)
@GraphicsMode(GraphicsMode.Mode.NATIVE)
@Config(qualifiers = "w411dp-h891dp-xxhdpi")
class GoalScreenshotTest {
    @get:Rule
    val composeRule = createComposeRule()

    private val goal = SampleData.goal
    private val weight = goal.copy(kind = GoalKind.WEIGHT, title = "Race weight", targetValue = 68.0)

    private val content = GoalEditorUiState.Form(goalFormState(goal), goal, canSave = true)

    private val shots: Map<String, GoalEditorUiState> = mapOf(
        "content" to content,
        "weight" to GoalEditorUiState.Form(goalFormState(weight), weight, canSave = true),
        "adding" to GoalEditorUiState.Form(goalFormState(goal).copy(title = ""), null, canSave = true),
        "offline" to content.copy(canSave = false, blocked = GoalBlocked.OFFLINE),
        "save-error" to content.copy(
            form = content.form.copy(errorMessage = "You're offline. Check your connection and try again.")
        ),
        "loading" to GoalEditorUiState.Loading,
        "error" to GoalEditorUiState.Failed(offline = true, message = null),
        "saved" to GoalEditorUiState.Saved
    )

    @Test
    fun lightScreenshots() {
        capture(dark = false, suffix = "light")
    }

    @Test
    fun darkScreenshots() {
        capture(dark = true, suffix = "dark")
    }

    @Test
    fun fontScale200Screenshots() {
        RuntimeEnvironment.setFontScale(2f)
        capture(dark = false, suffix = "font200")
    }

    @Test
    fun rowScreenshot() {
        composeRule.setContent { Themed(dark = false) { GoalRow(summary = goalSummaryText(goal), onClick = {}) } }
        composeRule.onRoot().captureRoboImage("src/test/screenshots/goal-row-light.png")
    }

    @Composable
    private fun Themed(dark: Boolean, content: @Composable () -> Unit) {
        FuelstrideTheme(darkTheme = dark, dynamicColor = false, content = content)
    }

    private fun capture(dark: Boolean, suffix: String) {
        var current by mutableStateOf<GoalEditorUiState>(content)
        composeRule.setContent { Themed(dark) { GoalEditorScreen(current) } }
        shots.forEach { (name, state) ->
            composeRule.runOnIdle { current = state }
            composeRule.waitForIdle()
            composeRule.onRoot().captureRoboImage("src/test/screenshots/goal-$name-$suffix.png")
        }
    }
}
