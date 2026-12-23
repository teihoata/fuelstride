@file:Suppress("MagicNumber", "LargeClass")

package nz.fuelstride.app.feature.settings

import java.time.Instant
import java.util.Base64
import kotlinx.coroutines.CompletableDeferred
import kotlinx.coroutines.ExperimentalCoroutinesApi
import kotlinx.coroutines.test.advanceUntilIdle
import kotlinx.coroutines.test.runTest
import nz.fuelstride.core.health.HealthConnectAvailability
import nz.fuelstride.core.model.ConnectMethod
import nz.fuelstride.core.model.ConnectionListResponse
import nz.fuelstride.core.model.ConnectionStartResponse
import nz.fuelstride.core.model.ConnectionStatus
import nz.fuelstride.core.model.ErrorCode
import nz.fuelstride.core.model.ImportFormat
import nz.fuelstride.core.model.JobAcceptedResponse
import nz.fuelstride.core.model.SourceId
import nz.fuelstride.core.network.ApiResult
import nz.fuelstride.core.repository.LoadErrorKind
import nz.fuelstride.core.repository.Loadable
import nz.fuelstride.core.sync.HealthSyncResult
import nz.fuelstride.core.sync.HealthSyncStatus
import org.junit.Assert.assertEquals
import org.junit.Assert.assertFalse
import org.junit.Assert.assertNull
import org.junit.Assert.assertTrue
import org.junit.Rule
import org.junit.Test

@OptIn(ExperimentalCoroutinesApi::class)
class ConnectionsViewModelTest {
    @get:Rule
    val mainRule = SettingsMainDispatcherRule()

    private fun viewModel(
        gateway: FakeSettingsGateway,
        store: FakeAppearanceStore = FakeAppearanceStore(),
        clock: () -> Long = { Instant.parse("2026-12-21T05:00:00Z").toEpochMilli() }
    ): ConnectionsViewModel = ConnectionsViewModel(
        gateway = gateway,
        appearanceStore = store,
        encodingDispatcher = mainRule.dispatcher,
        clock = clock
    )

    private fun FakeSettingsGateway.loadConnections(vararg connections: nz.fuelstride.core.model.Connection) {
        connectionsFlow.value = Loadable.Content(
            ConnectionListResponse(connections.toList(), null),
            isStale = false
        )
    }

    private fun ConnectionsViewModel.content(): ConnectionsContent = (state.value as ConnectionsUiState.Content).content

    @Test
    fun connectionsShowLoadingContentWithPoliciesAndEmptyList() = runTest(mainRule.dispatcher) {
        val gateway = FakeSettingsGateway()
        gateway.connectionsFlow.value = Loadable.Loading
        val viewModel = viewModel(gateway)
        assertEquals(ConnectionsUiState.Loading, viewModel.state.value)

        gateway.loadConnections(
            sampleConnection(SourceId.STRAVA, status = ConnectionStatus.DISCONNECTED, available = false),
            sampleConnection(SourceId.GARMIN, attribution = "Garmin"),
            sampleConnection(SourceId.OURA)
        )
        advanceUntilIdle()
        val content = viewModel.content()
        assertEquals(
            listOf("Oura", "Garmin", "Strava"),
            content.providers.map { it.label }
        )
        assertEquals("Connected", content.providers[0].statusLabel)
        assertEquals("Last synced 21/12/2026 18:00", content.providers[0].lastSyncedLabel)
        assertEquals("Garmin", content.providers[1].attribution)
        assertEquals("Not available on this server", content.providers[2].statusLabel)
        assertFalse(content.providers[2].available)
        assertTrue(content.providers[2].policyNote.contains("never used by AI", ignoreCase = true))
        assertEquals(HealthStoreState.GRANTED, content.healthState)
        assertEquals("Not synced yet", content.lastHealthSyncLabel)
        assertFalse(content.isStale)

        val emptyGateway = FakeSettingsGateway()
        emptyGateway.connectionsFlow.value = Loadable.Content(
            ConnectionListResponse(emptyList(), null),
            isStale = true
        )
        val emptyViewModel = viewModel(emptyGateway)
        advanceUntilIdle()
        val empty = emptyViewModel.content()
        assertTrue(empty.providers.isEmpty())
        assertTrue(empty.isStale)
    }

    @Test
    fun providerThatTakesAKeyIsMarkedSoItGetsNoConnectButton() = runTest(mainRule.dispatcher) {
        val gateway = FakeSettingsGateway()
        gateway.connectionsFlow.value = Loadable.Loading
        val viewModel = viewModel(gateway)

        gateway.loadConnections(
            sampleConnection(
                SourceId.GARMIN,
                status = ConnectionStatus.DISCONNECTED,
                connectMethod = ConnectMethod.API_KEY
            ),
            sampleConnection(SourceId.OURA, status = ConnectionStatus.DISCONNECTED)
        )
        advanceUntilIdle()

        val providers = viewModel.content().providers
        assertEquals(listOf("Oura" to false, "Garmin" to true), providers.map { it.label to it.takesKey })
    }

    @Test
    fun connectionsShowOfflineAndErrorStatesAndRetry() = runTest(mainRule.dispatcher) {
        val gateway = FakeSettingsGateway()
        gateway.connectionsFlow.value = Loadable.Error(LoadErrorKind.OFFLINE)
        val viewModel = viewModel(gateway)
        advanceUntilIdle()
        assertEquals(ConnectionsUiState.Offline, viewModel.state.value)

        gateway.connectionsFlow.value = Loadable.Error(LoadErrorKind.API, ErrorCode.INTERNAL_ERROR, "Server down")
        viewModel.retry()
        advanceUntilIdle()
        assertEquals(ConnectionsUiState.Error("Server down"), viewModel.state.value)

        gateway.connectionsFlow.value = Loadable.Error(LoadErrorKind.API)
        viewModel.retry()
        advanceUntilIdle()
        assertEquals(
            ConnectionsUiState.Error("Could not load connections. Try again."),
            viewModel.state.value
        )
    }

    @Test
    fun healthStatusReflectsPermissionAndAvailability() = runTest(mainRule.dispatcher) {
        val gateway = FakeSettingsGateway()
        gateway.healthStatusHandler = { HealthStoreStatus(HealthConnectAvailability.AVAILABLE, granted = false) }
        val needsPermission = viewModel(gateway)
        advanceUntilIdle()
        assertEquals(HealthStoreState.NEEDS_PERMISSION, needsPermission.content().healthState)

        gateway.healthStatusHandler = {
            HealthStoreStatus(HealthConnectAvailability.UPDATE_REQUIRED, granted = false)
        }
        val update = viewModel(gateway)
        advanceUntilIdle()
        assertEquals(HealthStoreState.UPDATE_REQUIRED, update.content().healthState)

        gateway.healthStatusHandler = {
            HealthStoreStatus(HealthConnectAvailability.UNAVAILABLE, granted = false)
        }
        val unavailable = viewModel(gateway)
        advanceUntilIdle()
        assertEquals(HealthStoreState.UNAVAILABLE, unavailable.content().healthState)
    }

    @Test
    fun syncNowRecordsLastSyncAndHandlesFailures() = runTest(mainRule.dispatcher) {
        val gateway = FakeSettingsGateway()
        val store = FakeAppearanceStore()
        val gate = CompletableDeferred<HealthSyncResult>()
        gateway.syncHealthHandler = { gate.await() }
        val viewModel = viewModel(gateway, store)
        advanceUntilIdle()

        viewModel.syncNow()
        assertTrue(viewModel.content().syncingHealth)
        gate.complete(HealthSyncResult(status = HealthSyncStatus.COMPLETED))
        advanceUntilIdle()
        val synced = viewModel.content()
        assertFalse(synced.syncingHealth)
        assertEquals("Health Connect synced.", synced.notice)
        assertFalse(synced.noticeIsError)
        assertEquals(Instant.parse("2026-12-21T05:00:00Z").toEpochMilli(), store.lastHealthSyncAt())
        assertEquals("Last synced 21/12/2026 18:00", synced.lastHealthSyncLabel)

        gateway.syncHealthHandler = { HealthSyncResult(status = HealthSyncStatus.RETRY) }
        viewModel.syncNow()
        advanceUntilIdle()
        assertTrue(viewModel.content().notice.orEmpty().contains("waiting to sync"))

        gateway.syncHealthHandler = {
            HealthSyncResult(
                status = HealthSyncStatus.FAILED,
                error = ApiResult.Error(ErrorCode.UPSTREAM_ERROR, "Provider down")
            )
        }
        viewModel.syncNow()
        advanceUntilIdle()
        val failed = viewModel.content()
        assertEquals("Provider down", failed.notice)
        assertTrue(failed.noticeIsError)

        gateway.syncHealthHandler = {
            HealthSyncResult(
                status = HealthSyncStatus.PERMISSION_REQUIRED,
                missingPermissions = setOf("p")
            )
        }
        viewModel.syncNow()
        advanceUntilIdle()
        assertEquals(HealthStoreState.NEEDS_PERMISSION, viewModel.content().healthState)
        assertTrue(viewModel.content().noticeIsError)

        gateway.syncHealthHandler = {
            HealthSyncResult(
                status = HealthSyncStatus.UNAVAILABLE,
                availability = HealthConnectAvailability.UNAVAILABLE
            )
        }
        viewModel.syncNow()
        advanceUntilIdle()
        assertEquals(HealthStoreState.UNAVAILABLE, viewModel.content().healthState)

        gateway.syncHealthHandler = { HealthSyncResult(status = HealthSyncStatus.NOT_SIGNED_IN) }
        viewModel.syncNow()
        advanceUntilIdle()
        assertEquals("Sign in to sync Health Connect.", viewModel.content().notice)
    }

    @Test
    fun connectProviderOpensCustomTabsAndClearsAuthorizationUrl() = runTest(mainRule.dispatcher) {
        val gateway = FakeSettingsGateway()
        gateway.connectionsFlow.value = Loadable.Content(
            ConnectionListResponse(listOf(sampleConnection(SourceId.OURA, ConnectionStatus.DISCONNECTED)), null),
            false
        )
        val gate = CompletableDeferred<ApiResult<ConnectionStartResponse>>()
        gateway.connectHandler = { gate.await() }
        val viewModel = viewModel(gateway)
        advanceUntilIdle()

        viewModel.connect(SourceId.OURA)
        assertEquals(SourceId.OURA, viewModel.content().startingProvider)
        gate.complete(
            ApiResult.Success(ConnectionStartResponse("https://provider.example/authorize", "state-1"))
        )
        advanceUntilIdle()
        assertNull(viewModel.content().startingProvider)
        assertEquals("https://provider.example/authorize", viewModel.content().authorizationUrl)

        viewModel.onAuthorizationOpened()
        assertNull(viewModel.content().authorizationUrl)

        gateway.connectHandler = { ApiResult.Offline }
        viewModel.connect(SourceId.OURA)
        advanceUntilIdle()
        assertTrue(viewModel.content().notice.orEmpty().contains("offline", ignoreCase = true))
        assertTrue(viewModel.content().noticeIsError)

        viewModel.onAuthorizationOpenFailed()
        assertEquals("Couldn't open the browser. Try again.", viewModel.content().notice)
    }

    @Test
    fun disconnectConfirmsAndHandlesErrorsAndOffline() = runTest(mainRule.dispatcher) {
        val gateway = FakeSettingsGateway()
        gateway.loadConnections(sampleConnection(SourceId.OURA))
        val gate = CompletableDeferred<ApiResult<Unit>>()
        gateway.disconnectHandler = { gate.await() }
        val viewModel = viewModel(gateway)
        advanceUntilIdle()
        val callsBefore = gateway.connectionsCalls

        viewModel.requestDisconnect(SourceId.OURA)
        assertEquals(SourceId.OURA, viewModel.content().pendingDisconnect)
        viewModel.dismissDisconnect()
        assertNull(viewModel.content().pendingDisconnect)

        viewModel.requestDisconnect(SourceId.OURA)
        viewModel.confirmDisconnect()
        assertEquals(SourceId.OURA, viewModel.content().disconnectingProvider)
        gate.complete(ApiResult.Success(Unit))
        advanceUntilIdle()
        assertEquals(listOf(SourceId.OURA), gateway.disconnectCalls)
        assertNull(viewModel.content().disconnectingProvider)
        assertEquals("Oura disconnected.", viewModel.content().notice)
        assertTrue(gateway.connectionsCalls > callsBefore)

        gateway.disconnectHandler = { ApiResult.Error(ErrorCode.NOT_FOUND, "missing") }
        viewModel.requestDisconnect(SourceId.OURA)
        viewModel.confirmDisconnect()
        advanceUntilIdle()
        assertEquals("That's no longer available.", viewModel.content().notice)
        assertTrue(viewModel.content().noticeIsError)

        gateway.disconnectHandler = { ApiResult.Offline }
        viewModel.requestDisconnect(SourceId.OURA)
        viewModel.confirmDisconnect()
        advanceUntilIdle()
        assertTrue(viewModel.content().notice.orEmpty().contains("disconnected"))
        assertFalse(viewModel.content().noticeIsError)
    }

    @Test
    fun importFileValidatesEncodesAndReportsStates() = runTest(mainRule.dispatcher) {
        val gateway = FakeSettingsGateway()
        val viewModel = viewModel(gateway)
        advanceUntilIdle()

        viewModel.importFile("notes.txt", byteArrayOf(1))
        assertEquals(
            FileImportState.Error("Choose a FIT, GPX or TCX file."),
            viewModel.content().importState
        )
        viewModel.importFile("run.gpx", ByteArray(0))
        assertEquals(FileImportState.Error("That file is empty."), viewModel.content().importState)
        assertTrue(gateway.importFileCalls.isEmpty())

        val gate = CompletableDeferred<ApiResult<JobAcceptedResponse>>()
        gateway.importFileHandler = { _, _, _ -> gate.await() }
        val bytes = "hello gpx".toByteArray()
        viewModel.importFile("Run.GPX", bytes)
        assertEquals(FileImportState.Uploading("Run.GPX"), viewModel.content().importState)
        gate.complete(ApiResult.Success(JobAcceptedResponse("job-1")))
        advanceUntilIdle()
        val call = gateway.importFileCalls.single()
        assertEquals("Run.GPX", call.first)
        assertEquals(ImportFormat.GPX, call.second)
        assertEquals(Base64.getEncoder().encodeToString(bytes), call.third)
        assertEquals(FileImportState.Started("Run.GPX"), viewModel.content().importState)

        gateway.importFileHandler = { _, _, _ -> ApiResult.Offline }
        viewModel.importFile("run.tcx", byteArrayOf(2))
        advanceUntilIdle()
        val offline = viewModel.content().importState as FileImportState.Error
        assertTrue(offline.message.contains("offline", ignoreCase = true))

        viewModel.onFileReadFailed()
        assertEquals(
            FileImportState.Error("Couldn't read that file. Choose it again."),
            viewModel.content().importState
        )
    }

    @Test
    fun connectionCallbackDeepLinkUpdatesNoticeAndReloads() = runTest(mainRule.dispatcher) {
        val gateway = FakeSettingsGateway()
        gateway.loadConnections(sampleConnection(SourceId.OURA, ConnectionStatus.DISCONNECTED))
        val viewModel = viewModel(gateway)
        advanceUntilIdle()
        val callsBefore = gateway.connectionsCalls

        viewModel.handleCallbackUri("fuelstride://connections/callback?provider=oura&status=connected")
        advanceUntilIdle()
        assertEquals("Oura connected.", viewModel.content().notice)
        assertFalse(viewModel.content().noticeIsError)
        assertTrue(gateway.connectionsCalls > callsBefore)

        viewModel.handleCallbackUri("fuelstride://connections/callback?provider=whoop&status=error")
        assertEquals("Couldn't connect WHOOP. Try again.", viewModel.content().notice)
        assertTrue(viewModel.content().noticeIsError)

        viewModel.handleCallbackUri("fuelstride://connections/callback?provider=mystery&status=connected")
        assertEquals("Couldn't recognise that connection provider. Try again.", viewModel.content().notice)
        assertTrue(viewModel.content().noticeIsError)

        viewModel.handleCallbackUri("https://example.test/not-ours")
        assertTrue(viewModel.content().noticeIsError)
    }
}
