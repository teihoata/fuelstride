package nz.fuelstride.app.feature.coach

import androidx.compose.runtime.CompositionLocalProvider
import androidx.compose.runtime.getValue
import androidx.compose.runtime.mutableStateOf
import androidx.compose.runtime.setValue
import androidx.compose.ui.platform.LocalDensity
import androidx.compose.ui.test.junit4.v2.createComposeRule
import androidx.compose.ui.test.onRoot
import androidx.compose.ui.unit.Density
import androidx.test.ext.junit.runners.AndroidJUnit4
import com.github.takahirom.roborazzi.captureRoboImage
import nz.fuelstride.core.model.CoachMessageRole
import nz.fuelstride.core.model.ProposalStatus
import nz.fuelstride.core.model.ToolActivityStatus
import nz.fuelstride.design.Appearance
import nz.fuelstride.design.FuelstrideTheme
import nz.fuelstride.design.ThemeSettings
import org.junit.Rule
import org.junit.Test
import org.junit.runner.RunWith
import org.robolectric.annotation.Config
import org.robolectric.annotation.GraphicsMode

@RunWith(AndroidJUnit4::class)
@GraphicsMode(GraphicsMode.Mode.NATIVE)
@Config(qualifiers = "w411dp-h891dp-xxhdpi", sdk = [36])
class CoachScreenshotTest {
    @get:Rule
    val composeRule = createComposeRule()

    @Test
    fun lightScreenshots() {
        capture(
            dark = false,
            fontScale = 1f,
            suffix = "light",
            states = allStates()
        )
    }

    @Test
    fun darkScreenshots() {
        capture(
            dark = true,
            fontScale = 1f,
            suffix = "dark",
            states = allStates()
        )
    }

    @Test
    fun fontScale200Screenshots() {
        capture(
            dark = false,
            fontScale = 2f,
            suffix = "font200",
            states = allStates().filter { (name, _) ->
                name in
                    setOf("empty", "conversation", "streaming-with-tool", "proposal-pending", "no-consent", "offline")
            }
        )
    }

    private fun capture(dark: Boolean, fontScale: Float, suffix: String, states: List<Pair<String, CoachUiState>>) {
        var current by mutableStateOf(states.first().second)
        composeRule.setContent {
            val density = LocalDensity.current
            CompositionLocalProvider(
                LocalDensity provides Density(density = density.density, fontScale = fontScale)
            ) {
                FuelstrideTheme(
                    settings = ThemeSettings(
                        appearance = if (dark) Appearance.Dark else Appearance.Light,
                        dynamicColor = false
                    ),
                    reduceMotion = true,
                    reduceTransparency = true
                ) {
                    CoachContent(
                        state = current,
                        onInputChange = {},
                        onSend = {},
                        onRetry = {},
                        onAccept = {},
                        onReject = {},
                        onRefresh = {}
                    )
                }
            }
        }
        states.forEach { (name, state) ->
            composeRule.runOnIdle { current = state }
            composeRule.waitForIdle()
            composeRule.onRoot().captureRoboImage("src/test/screenshots/coach-$name-$suffix.png")
        }
    }

    @Suppress("LongMethod")
    private fun allStates(): List<Pair<String, CoachUiState>> = listOf(
        "loading" to CoachUiState(screen = CoachScreenState.Loading),
        "empty" to CoachUiState(screen = CoachScreenState.Empty),
        "conversation" to CoachUiState(
            screen = CoachScreenState.Content,
            messages = history()
        ),
        "streaming-with-tool" to CoachUiState(
            screen = CoachScreenState.Content,
            isSending = true,
            messages = listOf(
                CoachMessageItem(
                    id = "u1",
                    role = CoachMessageRole.USER,
                    text = "How has my training been going?"
                ),
                CoachMessageItem(
                    id = "a1",
                    role = CoachMessageRole.ASSISTANT,
                    text = "",
                    toolActivities = listOf(
                        CoachToolActivity(
                            id = "get_training_summary-0",
                            tool = "get_training_summary",
                            label = "Looking at your last 4 weeks",
                            status = ToolActivityStatus.COMPLETED
                        ),
                        CoachToolActivity(
                            id = "get_active_plan-1",
                            tool = "get_active_plan",
                            label = "Reading your active plan",
                            status = ToolActivityStatus.STARTED
                        )
                    ),
                    isStreaming = true
                )
            )
        ),
        "proposal-pending" to CoachUiState(
            screen = CoachScreenState.Content,
            messages = proposalMessages(ProposalStatus.PENDING)
        ),
        "proposal-accepted" to CoachUiState(
            screen = CoachScreenState.Content,
            messages = proposalMessages(ProposalStatus.ACCEPTED)
        ),
        "stream-error" to CoachUiState(
            screen = CoachScreenState.Content,
            messages = listOf(
                CoachMessageItem(
                    id = "u1",
                    role = CoachMessageRole.USER,
                    text = "What should I eat before my long run?"
                ),
                CoachMessageItem(
                    id = "a1",
                    role = CoachMessageRole.ASSISTANT,
                    text = "Aim for",
                    errorMessage = "The coach lost its train of thought.",
                    canRetry = true
                )
            )
        ),
        "offline" to CoachUiState(
            screen = CoachScreenState.Content,
            isStale = true,
            messages = history()
        ),
        "proposal-rejected" to CoachUiState(
            screen = CoachScreenState.Content,
            messages = proposalMessages(ProposalStatus.REJECTED)
        ),
        "composer-error" to CoachUiState(
            screen = CoachScreenState.Content,
            messages = history(),
            input = "Can I run today?",
            composerError = CoachCopy.OFFLINE_SEND_ERROR
        ),
        "no-consent" to CoachUiState(screen = CoachScreenState.NoConsent),
        "server-unavailable" to CoachUiState(screen = CoachScreenState.ServerUnavailable),
        "load-error" to CoachUiState(
            screen = CoachScreenState.Error(
                CoachLoadError.Message(CoachCopy.LOAD_ERROR_DEFAULT)
            )
        )
    )

    private fun history(): List<CoachMessageItem> = listOf(
        CoachMessageItem(
            id = "u1",
            role = CoachMessageRole.USER,
            text = "How should I taper for race week?"
        ),
        CoachMessageItem(
            id = "a1",
            role = CoachMessageRole.ASSISTANT,
            text = "For race week, keep the easy runs short. Keep one light session early in the week " +
                "and start your taper after Wednesday."
        )
    )

    private fun proposalMessages(status: ProposalStatus): List<CoachMessageItem> = listOf(
        CoachMessageItem(
            id = "u1",
            role = CoachMessageRole.USER,
            text = "Can you change my plan for race week?"
        ),
        CoachMessageItem(
            id = "a1",
            role = CoachMessageRole.ASSISTANT,
            text = "Here is a change to make your race week lighter.",
            proposals = listOf(
                CoachProposalItem(
                    proposal = makeProposal(
                        id = "p1",
                        status = status,
                        summary = "A four-week threshold block with a cutback week."
                    )
                )
            )
        )
    )
}
