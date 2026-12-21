@file:Suppress("LargeClass", "LongMethod", "MagicNumber")

package nz.fuelstride.app.feature.settings

import kotlinx.coroutines.CompletableDeferred
import kotlinx.coroutines.ExperimentalCoroutinesApi
import kotlinx.coroutines.test.advanceUntilIdle
import kotlinx.coroutines.test.runTest
import nz.fuelstride.core.model.AccountExportResponse
import nz.fuelstride.core.model.ConnectionListResponse
import nz.fuelstride.core.model.ConnectionStatus
import nz.fuelstride.core.model.Consent
import nz.fuelstride.core.model.ErrorCode
import nz.fuelstride.core.model.SourceId
import nz.fuelstride.core.network.ApiResult
import nz.fuelstride.core.repository.LoadErrorKind
import nz.fuelstride.core.repository.Loadable
import org.junit.Assert.assertEquals
import org.junit.Assert.assertFalse
import org.junit.Assert.assertNotNull
import org.junit.Assert.assertNull
import org.junit.Assert.assertTrue
import org.junit.Rule
import org.junit.Test

@OptIn(ExperimentalCoroutinesApi::class)
class PrivacyViewModelTest {
    @get:Rule
    val mainRule = SettingsMainDispatcherRule()

    private fun PrivacyViewModel.content(): PrivacyContent = (state.value as PrivacyUiState.Content).content

    @Test
    fun privacyShowsLoadingContentAndStates() = runTest(mainRule.dispatcher) {
        val gateway = FakeSettingsGateway()
        gateway.consentFlow.value = Loadable.Loading
        val viewModel = PrivacyViewModel(gateway)
        assertEquals(PrivacyUiState.Loading, viewModel.state.value)

        gateway.consentFlow.value = Loadable.Content(sampleConsent(), isStale = true)
        advanceUntilIdle()
        val content = viewModel.content()
        assertTrue(content.aiProcessing)
        assertEquals(setOf(SourceId.HEALTH_CONNECT, SourceId.FILE_IMPORT), content.selected)
        assertEquals(
            listOf("Health Connect", "File import"),
            content.options.map { it.label }
        )
        assertTrue(content.isStale)

        gateway.consentFlow.value = Loadable.Error(LoadErrorKind.OFFLINE)
        viewModel.retry()
        advanceUntilIdle()
        assertEquals(PrivacyUiState.Offline, viewModel.state.value)

        gateway.consentFlow.value = Loadable.Error(LoadErrorKind.API, ErrorCode.INTERNAL_ERROR, "Server down")
        viewModel.retry()
        advanceUntilIdle()
        assertEquals(PrivacyUiState.Error("Server down"), viewModel.state.value)

        gateway.consentFlow.value = Loadable.Content(sampleConsent(), isStale = false)
        viewModel.retry()
        advanceUntilIdle()
        assertTrue(viewModel.state.value is PrivacyUiState.Content)
    }

    @Test
    fun privacyAddsConnectedCloudSourcesAndSurfacesOptionErrors() = runTest(mainRule.dispatcher) {
        val gateway = FakeSettingsGateway()
        gateway.consentFlow.value = Loadable.Content(
            sampleConsent(aiSources = listOf(SourceId.HEALTH_CONNECT, SourceId.OURA)),
            isStale = false
        )
        gateway.connectionsFlow.value = Loadable.Content(
            ConnectionListResponse(
                listOf(
                    sampleConnection(SourceId.OURA),
                    sampleConnection(SourceId.STRAVA),
                    sampleConnection(SourceId.WHOOP, status = ConnectionStatus.DISCONNECTED),
                    sampleConnection(SourceId.GARMIN, available = false)
                ),
                null
            ),
            isStale = false
        )
        val viewModel = PrivacyViewModel(gateway)
        advanceUntilIdle()
        val content = viewModel.content()
        assertEquals(
            listOf(SourceId.HEALTH_CONNECT, SourceId.FILE_IMPORT, SourceId.OURA),
            content.options.map { it.source }
        )
        assertEquals(setOf(SourceId.HEALTH_CONNECT, SourceId.OURA), content.selected)
        assertNull(content.optionsError)

        val errorGateway = FakeSettingsGateway()
        errorGateway.connectionsFlow.value = Loadable.Error(LoadErrorKind.API, ErrorCode.INTERNAL_ERROR, "Down")
        val errorViewModel = PrivacyViewModel(errorGateway)
        advanceUntilIdle()
        val errorContent = errorViewModel.content()
        assertEquals(listOf(SourceId.HEALTH_CONNECT, SourceId.FILE_IMPORT), errorContent.options.map { it.source })
        assertEquals("Down", errorContent.optionsError)

        errorGateway.connectionsFlow.value = Loadable.Content(
            ConnectionListResponse(listOf(sampleConnection(SourceId.POLAR)), null),
            false
        )
        errorViewModel.retryOptions()
        advanceUntilIdle()
        assertNull(errorViewModel.content().optionsError)
        assertTrue(errorViewModel.content().options.any { it.source == SourceId.POLAR })

        val offlineGateway = FakeSettingsGateway()
        offlineGateway.connectionsFlow.value = Loadable.Error(LoadErrorKind.OFFLINE)
        val offline = PrivacyViewModel(offlineGateway)
        advanceUntilIdle()
        assertTrue(offline.content().optionsError.orEmpty().contains("offline", ignoreCase = true))
    }

    @Test
    fun privacySavesConsentAndValidatesSourceChoice() = runTest(mainRule.dispatcher) {
        val gateway = FakeSettingsGateway()
        gateway.consentFlow.value = Loadable.Content(
            sampleConsent(aiSources = listOf(SourceId.HEALTH_CONNECT, SourceId.FILE_IMPORT)),
            isStale = false
        )
        gateway.connectionsFlow.value = Loadable.Content(
            ConnectionListResponse(listOf(sampleConnection(SourceId.OURA)), null),
            false
        )
        val viewModel = PrivacyViewModel(gateway)
        advanceUntilIdle()
        viewModel.toggleAiProcessing(false)
        assertFalse(viewModel.content().aiProcessing)
        viewModel.toggleSource(SourceId.FILE_IMPORT, false)
        viewModel.toggleSource(SourceId.HEALTH_CONNECT, false)
        viewModel.toggleAiProcessing(true)
        viewModel.saveConsent()
        val invalid = viewModel.content()
        assertTrue(invalid.noticeIsError)
        assertTrue(invalid.notice.orEmpty().contains("Choose at least one source"))
        assertTrue(gateway.updateConsentCalls.isEmpty())

        viewModel.toggleSource(SourceId.HEALTH_CONNECT, true)
        viewModel.toggleSource(SourceId.OURA, true)
        val gate = CompletableDeferred<ApiResult<Consent>>()
        gateway.updateConsentHandler = { body ->
            gate.await()
        }
        viewModel.saveConsent()
        assertTrue(viewModel.content().saving)
        gate.complete(
            ApiResult.Success(
                Consent(
                    userId = "user-1",
                    aiProcessing = true,
                    aiSources = listOf(SourceId.HEALTH_CONNECT, SourceId.OURA),
                    grantedAt = "2026-12-21T08:00:00Z"
                )
            )
        )
        advanceUntilIdle()
        val body = gateway.updateConsentCalls.single()
        assertTrue(body.aiProcessing)
        assertEquals(listOf(SourceId.HEALTH_CONNECT, SourceId.OURA), body.aiSources)
        val saved = viewModel.content()
        assertFalse(saved.saving)
        assertEquals("AI consent saved.", saved.notice)
        assertFalse(saved.noticeIsError)

        gateway.updateConsentHandler = { ApiResult.Offline }
        viewModel.saveConsent()
        advanceUntilIdle()
        val offline = viewModel.content()
        assertTrue(offline.notice.orEmpty().contains("offline", ignoreCase = true))
        assertFalse(offline.noticeIsError)

        gateway.updateConsentHandler = { ApiResult.Error(ErrorCode.VALIDATION_ERROR, "bad") }
        viewModel.saveConsent()
        advanceUntilIdle()
        assertEquals("Check the details and try again.", viewModel.content().notice)
        assertTrue(viewModel.content().noticeIsError)
    }

    @Test
    fun privacySavesConsentOffWithNoSources() = runTest(mainRule.dispatcher) {
        val gateway = FakeSettingsGateway()
        val viewModel = PrivacyViewModel(gateway)
        advanceUntilIdle()
        viewModel.toggleAiProcessing(false)
        viewModel.saveConsent()
        advanceUntilIdle()
        val body = gateway.updateConsentCalls.single()
        assertFalse(body.aiProcessing)
        assertTrue(body.aiSources.isEmpty())
    }

    @Test
    fun privacyExportsDataAndHandlesSaveAndFailures() = runTest(mainRule.dispatcher) {
        val gateway = FakeSettingsGateway()
        val gate = CompletableDeferred<ApiResult<AccountExportResponse>>()
        gateway.exportHandler = { gate.await() }
        val viewModel = PrivacyViewModel(gateway)
        advanceUntilIdle()

        viewModel.exportData()
        assertTrue(viewModel.content().exporting)
        gate.complete(ApiResult.Success(sampleExport()))
        advanceUntilIdle()
        val ready = viewModel.content()
        assertFalse(ready.exporting)
        assertEquals("fuelstride-export-2026-12-21.json", ready.exportReady?.filename)
        assertNotNull(ready.exportReady)
        assertTrue(ready.exportReady?.content.orEmpty().contains("alex.tane@example.test"))
        assertTrue(ready.exportReady?.content.orEmpty().contains("\n"))

        viewModel.onExportPromptOpened()
        assertNull(viewModel.content().exportReady)
        viewModel.onExportSaved(true)
        assertEquals("Your data export was saved.", viewModel.content().notice)
        assertFalse(viewModel.content().noticeIsError)
        viewModel.onExportSaved(false)
        assertTrue(viewModel.content().noticeIsError)

        gateway.exportHandler = { ApiResult.Offline }
        viewModel.exportData()
        advanceUntilIdle()
        assertTrue(viewModel.content().notice.orEmpty().contains("offline", ignoreCase = true))
        assertTrue(viewModel.content().noticeIsError)

        gateway.exportHandler = { ApiResult.Error(ErrorCode.INTERNAL_ERROR, "boom") }
        viewModel.exportData()
        advanceUntilIdle()
        assertEquals("Couldn't export your data. Try again.", viewModel.content().notice)
    }

    @Test
    fun privacyDeletesDataAfterConfirmationOrReportsFailure() = runTest(mainRule.dispatcher) {
        val gateway = FakeSettingsGateway()
        val gate = CompletableDeferred<ApiResult<Unit>>()
        gateway.deleteAccountHandler = { gate.await() }
        var deleted = 0
        val viewModel = PrivacyViewModel(gateway, onAccountDeleted = { deleted += 1 })
        advanceUntilIdle()

        viewModel.requestDelete()
        assertTrue(viewModel.content().showDeleteConfirm)
        viewModel.dismissDelete()
        assertFalse(viewModel.content().showDeleteConfirm)
        viewModel.requestDelete()
        viewModel.confirmDelete()
        assertTrue(viewModel.content().deleting)
        assertFalse(viewModel.content().showDeleteConfirm)
        gate.complete(ApiResult.Success(Unit))
        advanceUntilIdle()
        assertEquals(1, deleted)
        assertEquals(1, gateway.deleteAccountCalls)

        gateway.deleteAccountHandler = { ApiResult.Error(ErrorCode.FORBIDDEN, "no") }
        viewModel.requestDelete()
        viewModel.confirmDelete()
        advanceUntilIdle()
        val failed = viewModel.content()
        assertFalse(failed.deleting)
        assertEquals("You don't have access to that.", failed.notice)
        assertTrue(failed.noticeIsError)

        gateway.deleteAccountHandler = { ApiResult.Offline }
        viewModel.requestDelete()
        viewModel.confirmDelete()
        advanceUntilIdle()
        assertTrue(viewModel.content().notice.orEmpty().contains("offline", ignoreCase = true))
    }
}
