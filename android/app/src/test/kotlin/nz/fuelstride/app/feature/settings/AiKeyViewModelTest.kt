@file:Suppress("LargeClass", "LongMethod", "MagicNumber", "TooManyFunctions")

package nz.fuelstride.app.feature.settings

import kotlinx.coroutines.CompletableDeferred
import kotlinx.coroutines.ExperimentalCoroutinesApi
import kotlinx.coroutines.test.advanceUntilIdle
import kotlinx.coroutines.test.runTest
import nz.fuelstride.core.ai.aiKeyStatusLine
import nz.fuelstride.core.model.AiKeySource
import nz.fuelstride.core.model.AiProvider
import nz.fuelstride.core.model.AiSettingsResponse
import nz.fuelstride.core.model.ErrorCode
import nz.fuelstride.core.network.ApiResult
import org.junit.Assert.assertEquals
import org.junit.Assert.assertFalse
import org.junit.Assert.assertNotNull
import org.junit.Assert.assertNull
import org.junit.Assert.assertTrue
import org.junit.Rule
import org.junit.Test

@OptIn(ExperimentalCoroutinesApi::class)
class AiKeyViewModelTest {
    @get:Rule
    val mainRule = SettingsMainDispatcherRule()

    private val inventedGeminiKey = "AIza-invented-gemini-key-1a2b"
    private val inventedClaudeKey = "sk-ant-invented-claude-key-9z8y"

    @Test
    fun loadsEverySourceStateAndRetries() = runTest(mainRule.dispatcher) {
        val gateway = FakeSettingsGateway()
        gateway.aiSettingsHandler = { ApiResult.Success(sampleAiSettings()) }
        val viewModel = AiKeyViewModel(gateway)
        assertTrue(viewModel.state.value.load is AiKeyLoadState.Loading)
        advanceUntilIdle()
        val none = viewModel.state.value.settings
        assertNotNull(none)
        assertEquals("No AI connected yet", aiKeyStatusLine(none!!))
        assertEquals(AiProvider.GEMINI, viewModel.state.value.provider)

        val gemini = samplePersonalAiSettings(AiProvider.GEMINI, "1a2b")
        gateway.aiSettingsHandler = { ApiResult.Success(gemini) }
        viewModel.retry()
        advanceUntilIdle()
        assertEquals(gemini, viewModel.state.value.settings)
        assertEquals("Using your Gemini key (ends 1a2b)", aiKeyStatusLine(viewModel.state.value.settings!!))
        assertEquals(AiProvider.GEMINI, viewModel.state.value.provider)

        val claude = samplePersonalAiSettings(AiProvider.ANTHROPIC, "9z8y")
        gateway.aiSettingsHandler = { ApiResult.Success(claude) }
        viewModel.retry()
        advanceUntilIdle()
        assertEquals("Using your Claude key (ends 9z8y)", aiKeyStatusLine(viewModel.state.value.settings!!))
        assertEquals(AiProvider.ANTHROPIC, viewModel.state.value.provider)

        val operator = sampleAiSettings(source = AiKeySource.OPERATOR)
        gateway.aiSettingsHandler = { ApiResult.Success(operator) }
        viewModel.retry()
        advanceUntilIdle()
        assertEquals("Using this server's AI", aiKeyStatusLine(viewModel.state.value.settings!!))
        assertTrue(viewModel.state.value.load is AiKeyLoadState.Content)
    }

    @Test
    fun loadOfflineAndErrorsShowRetryableStates() = runTest(mainRule.dispatcher) {
        val gateway = FakeSettingsGateway()
        gateway.aiSettingsHandler = { ApiResult.Offline }
        val viewModel = AiKeyViewModel(gateway)
        advanceUntilIdle()
        assertEquals(AiKeyLoadState.Offline, viewModel.state.value.load)

        gateway.aiSettingsHandler = { ApiResult.Error(ErrorCode.INTERNAL_ERROR, "Server unavailable") }
        viewModel.retry()
        advanceUntilIdle()
        assertEquals(AiKeyLoadState.Error("Server unavailable"), viewModel.state.value.load)

        gateway.aiSettingsHandler = { ApiResult.Error(ErrorCode.INTERNAL_ERROR, "") }
        viewModel.retry()
        advanceUntilIdle()
        assertEquals(
            AiKeyLoadState.Error("Couldn't load your AI settings. Try again."),
            viewModel.state.value.load
        )
    }

    @Test
    fun providerChangeClearsTheTypedKeyAndMessages() = runTest(mainRule.dispatcher) {
        val gateway = FakeSettingsGateway()
        val viewModel = AiKeyViewModel(gateway)
        advanceUntilIdle()
        viewModel.onKeyChange(inventedGeminiKey)
        viewModel.pasteKey("")
        assertNotNull(viewModel.state.value.errorMessage)
        assertEquals(inventedGeminiKey, viewModel.state.value.keyInput)

        viewModel.selectProvider(AiProvider.ANTHROPIC)

        assertEquals(AiProvider.ANTHROPIC, viewModel.state.value.provider)
        assertEquals("", viewModel.state.value.keyInput)
        assertNull(viewModel.state.value.errorMessage)
    }

    @Test
    fun pasteKeySetsTheClipboardTextAndReportsAnEmptyClipboard() = runTest(mainRule.dispatcher) {
        val viewModel = AiKeyViewModel(FakeSettingsGateway())
        advanceUntilIdle()

        viewModel.pasteKey("  $inventedClaudeKey  ")
        assertEquals(inventedClaudeKey, viewModel.state.value.keyInput)
        assertNull(viewModel.state.value.errorMessage)

        viewModel.pasteKey("   ")
        assertEquals(inventedClaudeKey, viewModel.state.value.keyInput)
        assertTrue(viewModel.state.value.errorMessage.orEmpty().contains("clipboard"))
    }

    @Test
    fun checkAndSaveRequiresAKeyAndSendsItOnce() = runTest(mainRule.dispatcher) {
        val gateway = FakeSettingsGateway()
        val viewModel = AiKeyViewModel(gateway)
        advanceUntilIdle()

        viewModel.checkAndSave()
        assertEquals("Paste or type your key first.", viewModel.state.value.errorMessage)
        assertTrue(gateway.updateAiKeyCalls.isEmpty())

        val gate = CompletableDeferred<ApiResult<AiSettingsResponse>>()
        gateway.updateAiKeyHandler = { _, _ -> gate.await() }
        viewModel.pasteKey("  $inventedGeminiKey  ")
        viewModel.checkAndSave()
        advanceUntilIdle()

        val checking = viewModel.state.value
        assertTrue(checking.checking)
        assertEquals("", checking.keyInput)
        assertNull(checking.errorMessage)
        assertFalse(checking.canSubmit)
        assertEquals(
            listOf(AiProvider.GEMINI to inventedGeminiKey),
            gateway.updateAiKeyCalls
        )

        val saved = samplePersonalAiSettings(AiProvider.GEMINI, "1a2b")
        gate.complete(ApiResult.Success(saved))
        advanceUntilIdle()

        val done = viewModel.state.value
        assertFalse(done.checking)
        assertEquals(saved, done.settings)
        assertEquals("Using your Gemini key (ends 1a2b)", aiKeyStatusLine(done.settings!!))
        assertEquals("Key saved. It ends in 1a2b.", done.successMessage)
        assertEquals("", done.keyInput)
        assertNull(done.errorMessage)
    }

    @Test
    fun savedMessageWithoutHintStillConfirmsTheSave() = runTest(mainRule.dispatcher) {
        val gateway = FakeSettingsGateway()
        gateway.updateAiKeyHandler = { provider, _ ->
            ApiResult.Success(samplePersonalAiSettings(provider, "WXYZ").copy(keyHint = null))
        }
        val viewModel = AiKeyViewModel(gateway)
        advanceUntilIdle()
        viewModel.onKeyChange(inventedGeminiKey)
        viewModel.checkAndSave()
        advanceUntilIdle()
        assertEquals("Key saved.", viewModel.state.value.successMessage)
    }

    @Test
    fun invalidKeyShowsTheServersPlainReasonAndClearsTheKey() = runTest(mainRule.dispatcher) {
        val gateway = FakeSettingsGateway()
        gateway.updateAiKeyHandler = { _, _ ->
            ApiResult.Error(
                ErrorCode.VALIDATION_ERROR,
                "Google Gemini rejected this API key. Check that you copied the whole key and that it is active."
            )
        }
        val viewModel = AiKeyViewModel(gateway)
        advanceUntilIdle()
        viewModel.onKeyChange(inventedGeminiKey)
        viewModel.checkAndSave()
        advanceUntilIdle()

        val state = viewModel.state.value
        assertFalse(state.checking)
        assertEquals(
            "Google Gemini rejected this API key. Check that you copied the whole key and that it is active.",
            state.errorMessage
        )
        assertEquals("", state.keyInput)
        assertNull(state.successMessage)
        assertFalse(state.errorMessage.orEmpty().contains(inventedGeminiKey))
    }

    @Test
    fun providerOutageShowsTheServersTryAgainReasonAndRedactsEchoedKeys() = runTest(mainRule.dispatcher) {
        val gateway = FakeSettingsGateway()
        gateway.updateAiKeyHandler = { _, _ ->
            ApiResult.Error(
                ErrorCode.UPSTREAM_ERROR,
                "Could not check the API key with Google Gemini right now. Try again shortly."
            )
        }
        val viewModel = AiKeyViewModel(gateway)
        advanceUntilIdle()
        viewModel.onKeyChange(inventedGeminiKey)
        viewModel.checkAndSave()
        advanceUntilIdle()
        assertEquals(
            "Could not check the API key with Google Gemini right now. Try again shortly.",
            viewModel.state.value.errorMessage
        )

        gateway.updateAiKeyHandler = { _, key ->
            ApiResult.Error(ErrorCode.INTERNAL_ERROR, "Unexpected problem with $key")
        }
        viewModel.onKeyChange(inventedClaudeKey)
        viewModel.checkAndSave()
        advanceUntilIdle()
        val message = viewModel.state.value.errorMessage.orEmpty()
        assertTrue(message.contains("Unexpected problem with the key"))
        assertFalse(message.contains(inventedClaudeKey))
    }

    @Test
    fun offlineSaveKeepsTheKeyClearedAndOffersTryAgain() = runTest(mainRule.dispatcher) {
        val gateway = FakeSettingsGateway()
        gateway.updateAiKeyHandler = { _, _ -> ApiResult.Offline }
        val viewModel = AiKeyViewModel(gateway)
        advanceUntilIdle()
        viewModel.onKeyChange(inventedGeminiKey)
        viewModel.checkAndSave()
        advanceUntilIdle()
        val state = viewModel.state.value
        assertFalse(state.checking)
        assertEquals("", state.keyInput)
        assertTrue(state.errorMessage.orEmpty().contains("offline", ignoreCase = true))
    }

    @Test
    fun removeKeyConfirmsDeletesAndRefreshesTheStateLine() = runTest(mainRule.dispatcher) {
        val gateway = FakeSettingsGateway()
        gateway.aiSettingsHandler = { ApiResult.Success(samplePersonalAiSettings(AiProvider.GEMINI, "1a2b")) }
        val viewModel = AiKeyViewModel(gateway)
        advanceUntilIdle()

        viewModel.requestRemove()
        assertTrue(viewModel.state.value.showRemoveConfirm)

        val gate = CompletableDeferred<ApiResult<Unit>>()
        gateway.removeAiKeyHandler = { gate.await() }
        viewModel.confirmRemove()
        advanceUntilIdle()
        assertTrue(viewModel.state.value.removing)
        assertEquals(1, gateway.removeAiKeyCalls)

        val operator = sampleAiSettings(source = AiKeySource.OPERATOR)
        gateway.aiSettingsHandler = { ApiResult.Success(operator) }
        gate.complete(ApiResult.Success(Unit))
        advanceUntilIdle()

        val state = viewModel.state.value
        assertFalse(state.removing)
        assertFalse(state.showRemoveConfirm)
        assertEquals("Your key was removed.", state.successMessage)
        assertEquals(operator, state.settings)
        assertEquals("Using this server's AI", aiKeyStatusLine(state.settings!!))
        assertEquals(2, gateway.aiSettingsCalls)
    }

    @Test
    fun removeKeyFallsBackToNoAiWhenTheRefreshFails() = runTest(mainRule.dispatcher) {
        val gateway = FakeSettingsGateway()
        gateway.aiSettingsHandler = { ApiResult.Success(samplePersonalAiSettings()) }
        val viewModel = AiKeyViewModel(gateway)
        advanceUntilIdle()
        viewModel.requestRemove()
        gateway.aiSettingsHandler = { ApiResult.Offline }
        viewModel.confirmRemove()
        advanceUntilIdle()

        val state = viewModel.state.value
        assertEquals(AiKeySource.NONE, state.settings?.source)
        assertFalse(state.settings?.keySet ?: true)
        assertNull(state.settings?.keyHint)
        assertEquals("No AI connected yet", aiKeyStatusLine(state.settings!!))
        assertFalse(state.showRemoveConfirm)
    }

    @Test
    fun removeKeyErrorsStayInTheConfirmSheet() = runTest(mainRule.dispatcher) {
        val gateway = FakeSettingsGateway()
        gateway.aiSettingsHandler = { ApiResult.Success(samplePersonalAiSettings()) }
        val viewModel = AiKeyViewModel(gateway)
        advanceUntilIdle()
        viewModel.requestRemove()
        gateway.removeAiKeyHandler = { ApiResult.Offline }
        viewModel.confirmRemove()
        advanceUntilIdle()
        assertTrue(viewModel.state.value.removeError.orEmpty().contains("offline", ignoreCase = true))
        assertTrue(viewModel.state.value.showRemoveConfirm)
        assertFalse(viewModel.state.value.removing)

        viewModel.dismissRemove()
        assertFalse(viewModel.state.value.showRemoveConfirm)

        viewModel.requestRemove()
        gateway.removeAiKeyHandler = { ApiResult.Error(ErrorCode.INTERNAL_ERROR, "boom") }
        viewModel.confirmRemove()
        advanceUntilIdle()
        assertEquals("Couldn't remove your key. Try again.", viewModel.state.value.removeError)
        assertTrue(viewModel.state.value.showRemoveConfirm)
    }

    @Test
    fun removeIsOnlyOfferedForAPersonalKey() = runTest(mainRule.dispatcher) {
        val gateway = FakeSettingsGateway()
        gateway.aiSettingsHandler = { ApiResult.Success(sampleAiSettings(source = AiKeySource.OPERATOR)) }
        val viewModel = AiKeyViewModel(gateway)
        advanceUntilIdle()
        viewModel.requestRemove()
        assertFalse(viewModel.state.value.showRemoveConfirm)
        assertTrue(gateway.updateAiKeyCalls.isEmpty())
    }

    @Test
    fun browserFailureIsReportedInPlainWords() = runTest(mainRule.dispatcher) {
        val viewModel = AiKeyViewModel(FakeSettingsGateway())
        advanceUntilIdle()
        viewModel.onBrowserOpenFailed("https://aistudio.google.com/api-keys")
        assertTrue(viewModel.state.value.browserError.orEmpty().contains("https://aistudio.google.com/api-keys"))
        viewModel.onKeyChange("x")
        assertNull(viewModel.state.value.browserError)
    }
}
