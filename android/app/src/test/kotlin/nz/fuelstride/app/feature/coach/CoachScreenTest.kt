package nz.fuelstride.app.feature.coach

import androidx.compose.ui.test.assertIsEnabled
import androidx.compose.ui.test.assertIsNotEnabled
import androidx.compose.ui.test.hasSetTextAction
import androidx.compose.ui.test.junit4.v2.createComposeRule
import androidx.compose.ui.test.onNodeWithContentDescription
import androidx.compose.ui.test.onNodeWithText
import androidx.compose.ui.test.performClick
import androidx.test.ext.junit.runners.AndroidJUnit4
import nz.fuelstride.core.model.CoachMessageRole
import nz.fuelstride.design.FuelstrideTheme
import org.junit.Assert.assertEquals
import org.junit.Rule
import org.junit.Test
import org.junit.runner.RunWith
import org.robolectric.annotation.Config

@RunWith(AndroidJUnit4::class)
@Config(qualifiers = "w411dp-h891dp-xxhdpi", sdk = [36])
class CoachScreenTest {
    @get:Rule
    val composeRule = createComposeRule()

    @Test
    fun aiOffStateExplainsHowToTurnItOnAndChecksAgain() {
        var refreshes = 0
        setCoachContent(
            state = CoachUiState(screen = CoachScreenState.NoConsent),
            onRefresh = { refreshes += 1 }
        )

        composeRule.onNodeWithText("AI is off").assertExists()
        composeRule.onNodeWithText(CoachCopy.AI_OFF_MESSAGE).assertExists()
        composeRule.onNodeWithText(CoachCopy.AI_OFF_ACTION).performClick()
        assertEquals(1, refreshes)
    }

    @Test
    fun serverOffStateShowsHowToFixIt() {
        var connectCalls = 0
        setCoachContent(
            state = CoachUiState(screen = CoachScreenState.ServerUnavailable),
            onConnectAi = { connectCalls += 1 }
        )

        composeRule.onNodeWithText("Coach is switched off").assertExists()
        composeRule.onNodeWithText(CoachCopy.SERVER_OFF_MESSAGE).assertExists()
        composeRule.onNodeWithText(CoachCopy.SERVER_OFF_ACTION).assertExists()
        composeRule.onNodeWithText(CoachCopy.CONNECT_AI_ACTION).performClick()
        assertEquals(1, connectCalls)
    }

    @Test
    fun composerEnablesSendOnlyWithTextAndCallsSend() {
        var sends = 0
        setCoachContent(
            state = CoachUiState(screen = CoachScreenState.Empty, input = "Hello"),
            onSend = { sends += 1 }
        )

        composeRule.onNodeWithText(CoachCopy.DISCLAIMER).assertExists()
        composeRule.onNode(hasSetTextAction()).assertExists()
        composeRule.onNodeWithContentDescription(CoachCopy.SEND_LABEL).performClick()
        assertEquals(1, sends)
    }

    @Test
    fun composerSendIsDisabledWithoutText() {
        setCoachContent(state = CoachUiState(screen = CoachScreenState.Empty, input = "  "))

        composeRule.onNodeWithContentDescription(CoachCopy.SEND_LABEL).assertIsNotEnabled()
    }

    @Test
    fun proposalCardCallsAcceptAndReject() {
        var accepted = ""
        var rejected = ""
        val proposal = makeProposal(id = "p1")
        setCoachContent(
            state = CoachUiState(
                screen = CoachScreenState.Content,
                messages = listOf(
                    CoachMessageItem(
                        id = "a1",
                        role = CoachMessageRole.ASSISTANT,
                        text = "Here is a change.",
                        proposals = listOf(CoachProposalItem(proposal))
                    )
                )
            ),
            onAccept = { accepted = it },
            onReject = { rejected = it }
        )

        composeRule.onNodeWithText("Training plan").assertExists()
        composeRule.onNodeWithText(CoachCopy.ACCEPT).assertIsEnabled().performClick()
        composeRule.onNodeWithText(CoachCopy.REJECT).performClick()
        assertEquals("p1", accepted)
        assertEquals("p1", rejected)
    }

    @Test
    fun toolActivityChipDescribesItsState() {
        setCoachContent(
            state = CoachUiState(
                screen = CoachScreenState.Content,
                messages = listOf(
                    CoachMessageItem(
                        id = "a1",
                        role = CoachMessageRole.ASSISTANT,
                        text = "",
                        isStreaming = true,
                        toolActivities = listOf(
                            CoachToolActivity(
                                id = "t1",
                                tool = "get_training_summary",
                                label = "Looking at your last 4 weeks",
                                status = nz.fuelstride.core.model.ToolActivityStatus.COMPLETED
                            )
                        )
                    )
                )
            )
        )

        composeRule.onNodeWithContentDescription("Looking at your last 4 weeks, done").assertExists()
    }

    @Test
    fun streamErrorOffersTryAgainAndCallsRetry() {
        var retried = ""
        setCoachContent(
            state = CoachUiState(
                screen = CoachScreenState.Content,
                messages = listOf(
                    CoachMessageItem(
                        id = "a1",
                        role = CoachMessageRole.ASSISTANT,
                        text = "Aim for",
                        errorMessage = "The coach lost its train of thought.",
                        canRetry = true
                    )
                )
            ),
            onRetry = { retried = it }
        )

        composeRule.onNodeWithText(CoachCopy.TRY_AGAIN).performClick()
        assertEquals("a1", retried)
    }

    @Suppress("LongParameterList")
    private fun setCoachContent(
        state: CoachUiState,
        onInputChange: (String) -> Unit = {},
        onSend: () -> Unit = {},
        onRetry: (String) -> Unit = {},
        onAccept: (String) -> Unit = {},
        onReject: (String) -> Unit = {},
        onRefresh: () -> Unit = {},
        onConnectAi: () -> Unit = {}
    ) {
        composeRule.setContent {
            FuelstrideTheme(darkTheme = false, dynamicColor = false) {
                CoachContent(
                    state = state,
                    onInputChange = onInputChange,
                    onSend = onSend,
                    onRetry = onRetry,
                    onAccept = onAccept,
                    onReject = onReject,
                    onRefresh = onRefresh,
                    onConnectAi = onConnectAi
                )
            }
        }
    }
}
