@file:Suppress("MagicNumber", "LongMethod", "TooManyFunctions", "LargeClass")

package nz.fuelstride.app.feature.onboarding

import java.util.Base64
import kotlinx.coroutines.CompletableDeferred
import nz.fuelstride.core.model.ConnectMethod
import nz.fuelstride.core.model.ConnectionStatus
import nz.fuelstride.core.model.ImportFormat
import nz.fuelstride.core.model.SourceId
import nz.fuelstride.core.network.ApiResult
import org.junit.Assert.assertEquals
import org.junit.Assert.assertFalse
import org.junit.Assert.assertNotNull
import org.junit.Assert.assertNull
import org.junit.Assert.assertTrue
import org.junit.Rule
import org.junit.Test

class ConnectSourcesViewModelTest {
    @get:Rule
    val mainDispatcherRule = MainDispatcherRule()

    private val gateway = FakeOnboardingGateway()
    private val healthReader = FakeHealthReader()

    private fun viewModel(onNext: () -> Unit = {}): ConnectSourcesViewModel =
        ConnectSourcesViewModel(gateway, healthReader, onNext, encodingDispatcher = mainDispatcherRule.dispatcher)

    @Test
    fun loadsHealthAndOnlyAvailableCloudProviders() {
        gateway.connectionsHandler = {
            ApiResult.Success(
                listOf(
                    connection(SourceId.OURA),
                    connection(SourceId.WHOOP, status = ConnectionStatus.DISCONNECTED),
                    connection(SourceId.GARMIN, available = false),
                    connection(SourceId.HEALTH_CONNECT)
                )
            )
        }

        val viewModel = viewModel()

        assertEquals(HealthConnectAvailability.Available, viewModel.state.value.healthAvailability)
        assertEquals(HealthPermissionStatus.NEEDS_PERMISSION, viewModel.state.value.healthPermission)
        assertFalse(viewModel.state.value.connectionsLoading)
        assertEquals(listOf("Oura", "WHOOP"), viewModel.state.value.providers.map { it.label })
        assertTrue(viewModel.state.value.providers.first().connected)
        assertFalse(viewModel.state.value.providers.last().connected)
    }

    @Test
    fun connectionsShowLoadingUntilTheyArrive() {
        val gate = CompletableDeferred<ApiResult<List<nz.fuelstride.core.model.Connection>>>()
        gateway.connectionsHandler = { gate.await() }

        val viewModel = viewModel()

        assertTrue(viewModel.state.value.connectionsLoading)

        gate.complete(ApiResult.Success(listOf(connection(SourceId.POLAR))))

        assertFalse(viewModel.state.value.connectionsLoading)
        assertEquals(listOf("Polar"), viewModel.state.value.providers.map { it.label })
    }

    @Test
    fun offlineConnectionsShowAnErrorAndCanRetry() {
        gateway.connectionsHandler = { ApiResult.Offline }
        val viewModel = viewModel()

        assertFalse(viewModel.state.value.connectionsLoading)
        assertTrue(viewModel.state.value.connectionsError.orEmpty().contains("offline", ignoreCase = true))
        assertTrue(viewModel.state.value.providers.isEmpty())

        gateway.connectionsHandler = { ApiResult.Success(listOf(connection(SourceId.OURA))) }
        viewModel.retryConnections()

        assertNull(viewModel.state.value.connectionsError)
        assertEquals(listOf("Oura"), viewModel.state.value.providers.map { it.label })
    }

    @Test
    fun keyProvidersAreOfferedOnlyOnceTheyAreConnected() {
        gateway.connectionsHandler = {
            ApiResult.Success(
                listOf(
                    connection(
                        SourceId.GARMIN,
                        status = ConnectionStatus.DISCONNECTED,
                        connectMethod = ConnectMethod.API_KEY
                    ),
                    connection(SourceId.OURA, status = ConnectionStatus.DISCONNECTED),
                    connection(SourceId.POLAR, connectMethod = ConnectMethod.API_KEY)
                )
            )
        }

        val viewModel = viewModel()

        assertEquals(listOf("Oura", "Polar"), viewModel.state.value.providers.map { it.label })
    }

    @Test
    fun emptyConnectionListShowsTheEmptyState() {
        gateway.connectionsHandler = { ApiResult.Success(emptyList()) }

        val viewModel = viewModel()

        assertTrue(viewModel.state.value.providers.isEmpty())
        assertNull(viewModel.state.value.connectionsError)
    }

    @Test
    fun alreadyGrantedHealthConnectShowsGranted() {
        healthReader.granted = true

        val viewModel = viewModel()

        assertEquals(HealthPermissionStatus.GRANTED, viewModel.state.value.healthPermission)
    }

    @Test
    fun requestingHealthConnectPermissionShowsRequestingThenGranted() {
        val viewModel = viewModel()

        viewModel.requestHealthPermission()

        assertEquals(HealthPermissionStatus.GRANTED, viewModel.state.value.healthPermission)
        assertEquals(1, healthReader.requestCount)
    }

    @Test
    fun requestingPermissionShowsAskingUntilTheDialogAnswers() {
        val gate = CompletableDeferred<HealthPermissionOutcome>()
        healthReader.requestGate = gate
        val viewModel = viewModel()

        viewModel.requestHealthPermission()

        assertEquals(HealthPermissionStatus.REQUESTING, viewModel.state.value.healthPermission)

        gate.complete(HealthPermissionOutcome.Granted)

        assertEquals(HealthPermissionStatus.GRANTED, viewModel.state.value.healthPermission)
    }

    @Test
    fun deniedHealthConnectPermissionShowsDenied() {
        healthReader.outcome = HealthPermissionOutcome.Denied
        val viewModel = viewModel()

        viewModel.requestHealthPermission()

        assertEquals(HealthPermissionStatus.DENIED, viewModel.state.value.healthPermission)
    }

    @Test
    fun unavailableHealthConnectShowsUnavailable() {
        healthReader.availabilityValue = HealthConnectAvailability.Unavailable

        val viewModel = viewModel()

        assertEquals(HealthConnectAvailability.Unavailable, viewModel.state.value.healthAvailability)
        viewModel.requestHealthPermission()
        assertEquals(0, healthReader.requestCount)
    }

    @Test
    fun updateRequiredHealthConnectShowsUpdateRequired() {
        healthReader.availabilityValue = HealthConnectAvailability.UpdateRequired

        val viewModel = viewModel()

        assertEquals(HealthConnectAvailability.UpdateRequired, viewModel.state.value.healthAvailability)
    }

    @Test
    fun connectingAProviderOpensTheAuthorizationUrl() {
        gateway.connectionsHandler = {
            ApiResult.Success(listOf(connection(SourceId.OURA, status = ConnectionStatus.DISCONNECTED)))
        }
        val viewModel = viewModel()

        viewModel.connectProvider(SourceId.OURA)

        assertEquals(
            "https://provider.example/authorize/OURA",
            viewModel.state.value.authorizationUrl
        )
        assertNull(viewModel.state.value.startingProvider)
        viewModel.onAuthorizationOpened()
        assertNull(viewModel.state.value.authorizationUrl)
    }

    @Test
    fun startingAProviderShowsWhichOneIsOpening() {
        val gate = CompletableDeferred<ApiResult<nz.fuelstride.core.model.ConnectionStartResponse>>()
        gateway.startConnectionHandler = { gate.await() }
        val viewModel = viewModel()

        viewModel.connectProvider(SourceId.OURA)

        assertEquals(SourceId.OURA, viewModel.state.value.startingProvider)
        assertNull(viewModel.state.value.authorizationUrl)

        gate.complete(
            ApiResult.Success(
                nz.fuelstride.core.model.ConnectionStartResponse("https://provider.example/auth", "state-1")
            )
        )

        assertNull(viewModel.state.value.startingProvider)
        assertEquals("https://provider.example/auth", viewModel.state.value.authorizationUrl)
    }

    @Test
    fun failingToStartAProviderShowsAnError() {
        gateway.startConnectionHandler = { ApiResult.Offline }
        val viewModel = viewModel()

        viewModel.connectProvider(SourceId.OURA)

        assertNull(viewModel.state.value.authorizationUrl)
        assertTrue(viewModel.state.value.providerError.orEmpty().contains("offline", ignoreCase = true))
    }

    @Test
    fun openingTheBrowserFailureShowsAnError() {
        val viewModel = viewModel()
        viewModel.connectProvider(SourceId.OURA)

        viewModel.onAuthorizationOpenFailed()

        assertNull(viewModel.state.value.authorizationUrl)
        assertNotNull(viewModel.state.value.providerError)
    }

    @Test
    fun importRejectsUnsupportedAndEmptyFiles() {
        val viewModel = viewModel()

        viewModel.importFile("workout.txt", byteArrayOf(1))
        assertEquals("Choose a FIT, GPX or TCX file.", viewModel.state.value.importError)

        viewModel.importFile("workout.gpx", ByteArray(0))
        assertEquals("That file is empty.", viewModel.state.value.importError)
        assertTrue(gateway.importFileCalls.isEmpty())
    }

    @Test
    fun importingAFileEncodesItAndStartsTheJob() {
        val viewModel = viewModel()
        val bytes = "hello gpx".toByteArray()

        viewModel.importFile("Morning run.GPX", bytes)

        val call = gateway.importFileCalls.single()
        assertEquals("Morning run.GPX", call.first)
        assertEquals(ImportFormat.GPX, call.second)
        assertEquals(Base64.getEncoder().encodeToString(bytes), call.third)
        assertEquals(ImportState.Started("Morning run.GPX"), viewModel.state.value.importState)
        assertNull(viewModel.state.value.importError)
    }

    @Test
    fun importingShowsUploadingUntilTheJobStarts() {
        val gate = CompletableDeferred<ApiResult<nz.fuelstride.core.model.JobAcceptedResponse>>()
        gateway.importFileHandler = { _, _, _ -> gate.await() }
        val viewModel = viewModel()

        viewModel.importFile("run.fit", byteArrayOf(1, 2, 3))

        assertEquals(ImportState.Uploading("run.fit"), viewModel.state.value.importState)

        gate.complete(ApiResult.Success(nz.fuelstride.core.model.JobAcceptedResponse("job-1")))

        assertEquals(ImportState.Started("run.fit"), viewModel.state.value.importState)
    }

    @Test
    fun offlineImportShowsAnErrorAndReturnsToIdle() {
        gateway.importFileHandler = { _, _, _ -> ApiResult.Offline }
        val viewModel = viewModel()

        viewModel.importFile("run.tcx", byteArrayOf(1))

        assertEquals(ImportState.Idle, viewModel.state.value.importState)
        assertTrue(viewModel.state.value.importError.orEmpty().contains("offline", ignoreCase = true))
    }

    @Test
    fun clearImportErrorRemovesTheMessage() {
        val viewModel = viewModel()
        viewModel.importFile("bad.txt", byteArrayOf(1))

        viewModel.clearImportError()

        assertNull(viewModel.state.value.importError)
    }

    @Test
    fun continueMovesOn() {
        var next = 0
        val viewModel = viewModel { next += 1 }

        viewModel.continueToNext()

        assertEquals(1, next)
    }
}
