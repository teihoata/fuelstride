@file:Suppress("MagicNumber", "LongMethod")

package nz.fuelstride.app.feature

import androidx.compose.ui.test.junit4.v2.createComposeRule
import androidx.compose.ui.test.onNodeWithText
import androidx.compose.ui.test.performClick
import androidx.test.ext.junit.runners.AndroidJUnit4
import java.time.ZoneId
import nz.fuelstride.app.feature.coach.CoachContent
import nz.fuelstride.app.feature.coach.CoachScreenState
import nz.fuelstride.app.feature.coach.CoachUiState
import nz.fuelstride.app.feature.fuel.GenerateWeekActions
import nz.fuelstride.app.feature.fuel.GenerateWeekScreen
import nz.fuelstride.app.feature.fuel.GenerateWeekUiState
import nz.fuelstride.app.feature.shop.ReceiptCallbacks
import nz.fuelstride.app.feature.shop.ReceiptContent
import nz.fuelstride.app.feature.shop.ReceiptState
import nz.fuelstride.app.feature.train.PlanFlowActions
import nz.fuelstride.app.feature.train.PlanFlowScreen
import nz.fuelstride.app.feature.train.PlanFlowUi
import nz.fuelstride.core.repository.LoadErrorKind
import nz.fuelstride.design.FuelstrideTheme
import org.junit.Assert.assertEquals
import org.junit.Rule
import org.junit.Test
import org.junit.runner.RunWith
import org.robolectric.annotation.Config

@RunWith(AndroidJUnit4::class)
@Config(qualifiers = "w411dp-h891dp-xxhdpi", sdk = [36])
class UnavailableAiActionTest {
    @get:Rule
    val composeRule = createComposeRule()

    @Test
    fun coachUnavailableOffersConnectAnAi() {
        var connectCalls = 0
        composeRule.setContent {
            FuelstrideTheme(darkTheme = false, dynamicColor = false) {
                CoachContent(
                    state = CoachUiState(screen = CoachScreenState.ServerUnavailable),
                    onInputChange = {},
                    onSend = {},
                    onRetry = {},
                    onAccept = {},
                    onReject = {},
                    onRefresh = {},
                    onConnectAi = { connectCalls += 1 }
                )
            }
        }
        composeRule.onNodeWithText("Connect an AI").performClick()
        assertEquals(1, connectCalls)
    }

    @Test
    fun planGenerationUnavailableOffersConnectAnAi() {
        var connectCalls = 0
        composeRule.setContent {
            FuelstrideTheme(darkTheme = false, dynamicColor = false) {
                PlanFlowScreen(
                    flow = PlanFlowUi.Failed(
                        message = "Plan generation isn't available right now.",
                        goal = null,
                        aiUnavailable = true
                    ),
                    zone = ZoneId.of("Pacific/Auckland"),
                    actions = PlanFlowActions(onConnectAi = { connectCalls += 1 })
                )
            }
        }
        composeRule.onNodeWithText("Connect an AI").performClick()
        assertEquals(1, connectCalls)
    }

    @Test
    fun mealGenerationUnavailableOffersConnectAnAi() {
        var connectCalls = 0
        composeRule.setContent {
            FuelstrideTheme(darkTheme = false, dynamicColor = false) {
                GenerateWeekScreen(
                    state = GenerateWeekUiState.Failed(
                        message = "Meal-plan generation is not configured.",
                        aiUnavailable = true
                    ),
                    actions = GenerateWeekActions(onConnectAi = { connectCalls += 1 })
                )
            }
        }
        composeRule.onNodeWithText("Connect an AI").performClick()
        assertEquals(1, connectCalls)
    }

    @Test
    fun receiptScanUnavailableOffersConnectAnAi() {
        var connectCalls = 0
        composeRule.setContent {
            FuelstrideTheme(darkTheme = false, dynamicColor = false) {
                ReceiptContent(
                    state = ReceiptState.Error(
                        kind = LoadErrorKind.API,
                        message = "Receipt reading is not available until the AI service is configured.",
                        aiUnavailable = true
                    ),
                    editor = null,
                    callbacks = ReceiptCallbacks(connectAi = { connectCalls += 1 })
                )
            }
        }
        composeRule.onNodeWithText("Connect an AI").performClick()
        assertEquals(1, connectCalls)
    }
}
