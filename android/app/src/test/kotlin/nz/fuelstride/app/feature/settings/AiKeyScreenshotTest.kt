@file:Suppress("LargeClass", "LongMethod", "LongParameterList", "MagicNumber", "TooManyFunctions")

package nz.fuelstride.app.feature.settings

import androidx.compose.runtime.Composable
import androidx.compose.runtime.getValue
import androidx.compose.runtime.mutableStateOf
import androidx.compose.runtime.setValue
import androidx.compose.ui.test.isDialog
import androidx.compose.ui.test.junit4.v2.createComposeRule
import androidx.compose.ui.test.onRoot
import androidx.test.ext.junit.runners.AndroidJUnit4
import com.github.takahirom.roborazzi.RoborazziOptions
import com.github.takahirom.roborazzi.captureRoboImage
import nz.fuelstride.core.model.AiKeySource
import nz.fuelstride.core.model.AiProvider
import nz.fuelstride.design.Appearance
import nz.fuelstride.design.FuelstrideTheme
import nz.fuelstride.design.ThemeSettings
import org.junit.Rule
import org.junit.Test
import org.junit.runner.RunWith
import org.robolectric.RuntimeEnvironment
import org.robolectric.annotation.Config
import org.robolectric.annotation.GraphicsMode

private const val DIALOG_PIXEL_TOLERANCE: Int = 8

private data class AiKeyShot(
    val name: String,
    val state: AiKeyUiState,
    val pasteAvailable: Boolean = false,
    val dialog: Boolean = false
)

private fun aiKeyShots(): List<AiKeyShot> = listOf(
    AiKeyShot("loading", AiKeyUiState(load = AiKeyLoadState.Loading)),
    AiKeyShot("no-key", AiKeyUiState(load = AiKeyLoadState.Content(sampleAiSettings()))),
    AiKeyShot(
        "paste-ready",
        AiKeyUiState(load = AiKeyLoadState.Content(sampleAiSettings())),
        pasteAvailable = true
    ),
    AiKeyShot(
        "using-gemini",
        AiKeyUiState(
            load = AiKeyLoadState.Content(samplePersonalAiSettings(AiProvider.GEMINI, "1a2b"))
        )
    ),
    AiKeyShot(
        "using-claude",
        AiKeyUiState(
            load = AiKeyLoadState.Content(samplePersonalAiSettings(AiProvider.ANTHROPIC, "9z8y")),
            provider = AiProvider.ANTHROPIC
        )
    ),
    AiKeyShot(
        "using-server",
        AiKeyUiState(
            load = AiKeyLoadState.Content(sampleAiSettings(source = AiKeySource.OPERATOR))
        )
    ),
    AiKeyShot(
        "checking",
        AiKeyUiState(
            load = AiKeyLoadState.Content(sampleAiSettings()),
            checking = true
        )
    ),
    AiKeyShot(
        "saved",
        AiKeyUiState(
            load = AiKeyLoadState.Content(samplePersonalAiSettings(AiProvider.GEMINI, "1a2b")),
            successMessage = "Key saved. It ends in 1a2b."
        )
    ),
    AiKeyShot(
        "invalid-key",
        AiKeyUiState(
            load = AiKeyLoadState.Content(sampleAiSettings()),
            errorMessage = "Google Gemini rejected this API key. Check that you copied the whole " +
                "key and that it is active."
        )
    ),
    AiKeyShot(
        "remove-confirm",
        AiKeyUiState(
            load = AiKeyLoadState.Content(samplePersonalAiSettings(AiProvider.GEMINI, "1a2b")),
            showRemoveConfirm = true
        ),
        dialog = true
    ),
    AiKeyShot("offline", AiKeyUiState(load = AiKeyLoadState.Offline)),
    AiKeyShot(
        "error",
        AiKeyUiState(load = AiKeyLoadState.Error("Couldn't reach Fuelstride. Try again."))
    ),
    AiKeyShot(
        "stale",
        AiKeyUiState(
            load = AiKeyLoadState.Content(samplePersonalAiSettings(AiProvider.GEMINI, "1a2b"), isStale = true)
        )
    )
)

@RunWith(AndroidJUnit4::class)
@GraphicsMode(GraphicsMode.Mode.NATIVE)
@Config(qualifiers = "w411dp-h1600dp-xxhdpi")
class AiKeyScreenshotTest {
    @get:Rule
    val composeRule = createComposeRule()

    @Test
    fun lightScreenshots() {
        capture(aiKeyShots(), dark = false, fontScale = 1f, suffix = "light")
    }

    @Test
    fun darkScreenshots() {
        capture(aiKeyShots(), dark = true, fontScale = 1f, suffix = "dark")
    }

    @Test
    @Config(qualifiers = "w411dp-h2400dp-xxhdpi")
    fun fontScale200Screenshots() {
        capture(aiKeyShots(), dark = false, fontScale = 2f, suffix = "font200")
    }

    private fun capture(shots: List<AiKeyShot>, dark: Boolean, fontScale: Float, suffix: String) {
        RuntimeEnvironment.setFontScale(fontScale)
        var current by mutableStateOf(shots.first())
        composeRule.setContent {
            FuelstrideTheme(
                settings = ThemeSettings(
                    appearance = if (dark) Appearance.Dark else Appearance.Light,
                    dynamicColor = false
                ),
                reduceMotion = true,
                reduceTransparency = true
            ) {
                ShotContent(current)
            }
        }
        shots.forEach { shot ->
            composeRule.runOnIdle { current = shot }
            composeRule.waitForIdle()
            val target = if (shot.dialog) composeRule.onNode(isDialog()) else composeRule.onRoot()
            val path = "src/test/screenshots/settings-ai-${shot.name}-$suffix.png"
            if (shot.dialog) {
                val options = RoborazziOptions(
                    compareOptions = RoborazziOptions.CompareOptions(
                        resultValidator = { result -> result.pixelDifferences <= DIALOG_PIXEL_TOLERANCE }
                    )
                )
                target.captureRoboImage(path, options)
            } else {
                target.captureRoboImage(path)
            }
        }
    }

    @Composable
    private fun ShotContent(shot: AiKeyShot) {
        AiKeyScreen(
            state = shot.state,
            actions = AiKeyActions(),
            pasteAvailable = shot.pasteAvailable
        )
    }
}
