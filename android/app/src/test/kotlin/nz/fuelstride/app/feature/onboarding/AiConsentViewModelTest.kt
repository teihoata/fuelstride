@file:Suppress("MagicNumber", "LongMethod", "TooManyFunctions", "LargeClass")

package nz.fuelstride.app.feature.onboarding

import kotlinx.coroutines.CompletableDeferred
import nz.fuelstride.core.model.ConnectionStatus
import nz.fuelstride.core.model.Consent
import nz.fuelstride.core.model.SourceId
import nz.fuelstride.core.model.UpdateConsentBody
import nz.fuelstride.core.network.ApiResult
import org.junit.Assert.assertEquals
import org.junit.Assert.assertFalse
import org.junit.Assert.assertNotNull
import org.junit.Assert.assertNull
import org.junit.Assert.assertTrue
import org.junit.Rule
import org.junit.Test

class AiConsentViewModelTest {
    @get:Rule
    val mainDispatcherRule = MainDispatcherRule()

    private val gateway = FakeOnboardingGateway()
    private val testRepo = testRepository()
    private val repository: OnboardingProgressRepository = testRepo.first
    private val store: FakeProgressStore = testRepo.second

    private fun viewModel(onNext: () -> Unit = {}): AiConsentViewModel =
        AiConsentViewModel(gateway, repository, onNext).also { it.refreshOptions() }

    private fun withConnectedCloud() {
        gateway.connectionsHandler = {
            ApiResult.Success(
                listOf(
                    connection(SourceId.OURA),
                    connection(SourceId.POLAR, status = ConnectionStatus.DISCONNECTED),
                    connection(SourceId.STRAVA),
                    connection(SourceId.GARMIN, available = false)
                )
            )
        }
    }

    @Test
    fun loadsBaseSourcesAndConnectedCloudProvidersOnly() {
        withConnectedCloud()

        val viewModel = viewModel()

        assertFalse(viewModel.state.value.loadingOptions)
        assertEquals(
            listOf(SourceId.HEALTH_CONNECT, SourceId.FILE_IMPORT, SourceId.OURA),
            viewModel.state.value.options.map { it.source }
        )
        assertEquals(
            setOf(SourceId.HEALTH_CONNECT, SourceId.FILE_IMPORT, SourceId.OURA),
            viewModel.state.value.selected
        )
        assertEquals(viewModel.state.value.selected, store.stored.aiSources)
    }

    @Test
    fun stravaIsNeverOfferedForAi() {
        withConnectedCloud()

        val viewModel = viewModel()

        assertFalse(SourceId.STRAVA in viewModel.state.value.options.map { it.source })
        assertTrue(viewModel.state.value.options.any { it.label.contains("Strava") }.not())
    }

    @Test
    fun togglingASourceUpdatesTheSelectionAndDraft() {
        val viewModel = viewModel()

        viewModel.toggle(SourceId.HEALTH_CONNECT, false)

        assertEquals(setOf(SourceId.FILE_IMPORT), viewModel.state.value.selected)
        assertEquals(setOf(SourceId.FILE_IMPORT), store.stored.aiSources)

        viewModel.toggle(SourceId.HEALTH_CONNECT, true)

        assertEquals(setOf(SourceId.HEALTH_CONNECT, SourceId.FILE_IMPORT), viewModel.state.value.selected)
    }

    @Test
    fun uncheckingEverySourceSurvivesLeavingAndReturning() {
        val viewModel = viewModel()
        viewModel.toggle(SourceId.HEALTH_CONNECT, false)
        viewModel.toggle(SourceId.FILE_IMPORT, false)

        val resumed = AiConsentViewModel(gateway, repository) {}
        resumed.refreshOptions()

        assertTrue(resumed.state.value.selected.isEmpty())
    }

    @Test
    fun refreshOptionsPicksUpAProviderConnectedAfterTheFirstLook() {
        val viewModel = viewModel()
        assertEquals(
            listOf(SourceId.HEALTH_CONNECT, SourceId.FILE_IMPORT),
            viewModel.state.value.options.map { it.source }
        )

        gateway.connectionsHandler = {
            ApiResult.Success(listOf(connection(SourceId.WHOOP)))
        }
        viewModel.refreshOptions()

        assertEquals(
            listOf(SourceId.HEALTH_CONNECT, SourceId.FILE_IMPORT, SourceId.WHOOP),
            viewModel.state.value.options.map { it.source }
        )
        assertTrue(SourceId.WHOOP in viewModel.state.value.selected)
    }

    @Test
    fun refreshOptionsKeepsThePersonsChoices() {
        val viewModel = viewModel()
        viewModel.toggle(SourceId.FILE_IMPORT, false)
        gateway.connectionsHandler = {
            ApiResult.Success(listOf(connection(SourceId.WHOOP)))
        }
        viewModel.refreshOptions()

        assertEquals(setOf(SourceId.HEALTH_CONNECT, SourceId.WHOOP), viewModel.state.value.selected)
    }

    @Test
    fun enablingWithNoSourcesDoesNothing() {
        var next = 0
        val viewModel = viewModel { next += 1 }
        viewModel.toggle(SourceId.HEALTH_CONNECT, false)
        viewModel.toggle(SourceId.FILE_IMPORT, false)

        viewModel.enableAi()

        assertTrue(gateway.updateConsentCalls.isEmpty())
        assertEquals(0, next)
        assertTrue(viewModel.state.value.selected.isEmpty())
    }

    @Test
    fun enableAiSavesConsentWithTheChosenSources() {
        withConnectedCloud()
        var next = 0
        val viewModel = viewModel { next += 1 }
        viewModel.toggle(SourceId.FILE_IMPORT, false)

        viewModel.enableAi()

        val body = gateway.updateConsentCalls.single()
        assertEquals(
            UpdateConsentBody(
                aiProcessing = true,
                aiSources = listOf(SourceId.HEALTH_CONNECT, SourceId.OURA)
            ),
            body
        )
        assertEquals(true, store.stored.aiConsentOn)
        assertEquals(setOf(SourceId.HEALTH_CONNECT, SourceId.OURA), store.stored.aiSources)
        assertEquals(1, next)
        assertFalse(viewModel.state.value.isSaving)
    }

    @Test
    fun notNowLeavesAiFeaturesOff() {
        var next = 0
        val viewModel = viewModel { next += 1 }

        viewModel.notNow()

        val body = gateway.updateConsentCalls.single()
        assertEquals(UpdateConsentBody(aiProcessing = false, aiSources = emptyList()), body)
        assertEquals(false, store.stored.aiConsentOn)
        assertTrue(store.stored.aiSources.isEmpty())
        assertEquals(1, next)
    }

    @Test
    fun savingShowsLoadingUntilTheConsentIsStored() {
        val gate = CompletableDeferred<ApiResult<Consent>>()
        gateway.updateConsentHandler = { gate.await() }
        val viewModel = viewModel()

        viewModel.enableAi()

        assertTrue(viewModel.state.value.isSaving)

        gate.complete(
            ApiResult.Success(
                Consent("user-1", true, listOf(SourceId.HEALTH_CONNECT, SourceId.FILE_IMPORT), "2026-12-21T08:00:00Z")
            )
        )

        assertFalse(viewModel.state.value.isSaving)
    }

    @Test
    fun offlineSaveShowsAnErrorAndStaysOnTheStep() {
        var next = 0
        gateway.updateConsentHandler = { ApiResult.Offline }
        val viewModel = viewModel { next += 1 }

        viewModel.notNow()

        assertTrue(viewModel.state.value.errorMessage.orEmpty().contains("offline", ignoreCase = true))
        assertFalse(viewModel.state.value.isSaving)
        assertEquals(0, next)
        assertNull(store.stored.aiConsentOn)
    }

    @Test
    fun failingToLoadConnectionsStillOffersThePrimarySources() {
        gateway.connectionsHandler = { ApiResult.Offline }

        val viewModel = viewModel()

        assertEquals(
            listOf(SourceId.HEALTH_CONNECT, SourceId.FILE_IMPORT),
            viewModel.state.value.options.map { it.source }
        )
        assertNotNull(viewModel.state.value.optionsError)
        assertFalse(viewModel.state.value.loadingOptions)
    }

    @Test
    fun retryOptionsReloadsConnectedProviders() {
        gateway.connectionsHandler = { ApiResult.Offline }
        val viewModel = viewModel()
        withConnectedCloud()

        viewModel.retryOptions()

        assertNull(viewModel.state.value.optionsError)
        assertEquals(
            listOf(SourceId.HEALTH_CONNECT, SourceId.FILE_IMPORT, SourceId.OURA),
            viewModel.state.value.options.map { it.source }
        )
    }
}
