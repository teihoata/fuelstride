@file:Suppress("MagicNumber")

package nz.fuelstride.app.feature.settings

import kotlinx.coroutines.CompletableDeferred
import kotlinx.coroutines.ExperimentalCoroutinesApi
import kotlinx.coroutines.test.advanceUntilIdle
import kotlinx.coroutines.test.runTest
import nz.fuelstride.core.model.EnergyUnit
import nz.fuelstride.core.model.ErrorCode
import nz.fuelstride.core.model.MeResponse
import nz.fuelstride.core.network.ApiResult
import nz.fuelstride.core.repository.LoadErrorKind
import nz.fuelstride.core.repository.Loadable
import nz.fuelstride.design.Appearance
import nz.fuelstride.design.GeneratedTokens
import nz.fuelstride.design.ThemeSettings
import org.junit.Assert.assertEquals
import org.junit.Assert.assertFalse
import org.junit.Assert.assertNull
import org.junit.Assert.assertTrue
import org.junit.Rule
import org.junit.Test

@OptIn(ExperimentalCoroutinesApi::class)
class AppearanceViewModelTest {
    @get:Rule
    val mainRule = SettingsMainDispatcherRule()

    @Test
    fun appearanceLoadsProfileAndKeepsTheme() = runTest(mainRule.dispatcher) {
        val gateway = FakeSettingsGateway()
        gateway.meFlow.value = Loadable.Loading
        val store = FakeAppearanceStore(
            ThemeSettings(
                seed = GeneratedTokens.Seed.OCEAN,
                appearance = Appearance.Dark,
                dynamicColor = false
            )
        )
        val viewModel = AppearanceViewModel(gateway, store)
        assertTrue(viewModel.state.value.loading)
        assertEquals(GeneratedTokens.Seed.OCEAN, viewModel.state.value.theme.seed)

        gateway.meFlow.value = Loadable.Content(sampleMe(energyUnit = EnergyUnit.KCAL), isStale = true)
        advanceUntilIdle()
        val state = viewModel.state.value
        assertFalse(state.loading)
        assertEquals(EnergyUnit.KCAL, state.energyUnit)
        assertTrue(state.isStale)
        assertNull(state.loadError)
    }

    @Test
    fun appearanceChangesUpdateTheStoreAndStateLive() = runTest(mainRule.dispatcher) {
        val gateway = FakeSettingsGateway()
        val store = FakeAppearanceStore()
        val viewModel = AppearanceViewModel(gateway, store)
        advanceUntilIdle()

        viewModel.updateSeed(GeneratedTokens.Seed.ROSE)
        assertEquals(GeneratedTokens.Seed.ROSE, store.themeSettings.value.seed)
        assertEquals(GeneratedTokens.Seed.ROSE, viewModel.state.value.theme.seed)

        viewModel.updateAppearance(Appearance.Light)
        assertEquals(Appearance.Light, store.themeSettings.value.appearance)
        assertEquals(Appearance.Light, viewModel.state.value.theme.appearance)

        viewModel.updateDynamicColor(false)
        assertFalse(store.themeSettings.value.dynamicColor)
        assertFalse(viewModel.state.value.theme.dynamicColor)

        store.setSeed(GeneratedTokens.Seed.GOLD)
        advanceUntilIdle()
        assertEquals(GeneratedTokens.Seed.GOLD, viewModel.state.value.theme.seed)
    }

    @Test
    fun energyUnitSavesThroughTheProfile() = runTest(mainRule.dispatcher) {
        val gateway = FakeSettingsGateway()
        gateway.meFlow.value = Loadable.Content(sampleMe(energyUnit = EnergyUnit.KJ), isStale = false)
        val gate = CompletableDeferred<ApiResult<MeResponse>>()
        gateway.updateProfileHandler = { gate.await() }
        val viewModel = AppearanceViewModel(gateway, FakeAppearanceStore())
        advanceUntilIdle()

        viewModel.updateEnergyUnit(EnergyUnit.KJ)
        assertTrue(gateway.updateProfileCalls.isEmpty())

        viewModel.updateEnergyUnit(EnergyUnit.KCAL)
        assertTrue(viewModel.state.value.savingEnergyUnit)
        gate.complete(ApiResult.Success(sampleMe(energyUnit = EnergyUnit.KCAL)))
        advanceUntilIdle()

        val body = gateway.updateProfileCalls.single()
        assertEquals(EnergyUnit.KCAL, body.energyUnit)
        val state = viewModel.state.value
        assertFalse(state.savingEnergyUnit)
        assertEquals(EnergyUnit.KCAL, state.energyUnit)
        assertEquals("Energy unit saved.", state.notice)
        assertFalse(state.noticeIsError)
    }

    @Test
    fun energyUnitOfflineAndErrorsAreReported() = runTest(mainRule.dispatcher) {
        val gateway = FakeSettingsGateway()
        gateway.meFlow.value = Loadable.Content(sampleMe(energyUnit = EnergyUnit.KJ), isStale = false)
        gateway.updateProfileHandler = { ApiResult.Offline }
        val viewModel = AppearanceViewModel(gateway, FakeAppearanceStore())
        advanceUntilIdle()

        viewModel.updateEnergyUnit(EnergyUnit.KCAL)
        advanceUntilIdle()
        val offline = viewModel.state.value
        assertEquals(EnergyUnit.KCAL, offline.energyUnit)
        assertTrue(offline.notice.orEmpty().contains("offline", ignoreCase = true))
        assertFalse(offline.noticeIsError)
        assertFalse(offline.savingEnergyUnit)

        gateway.updateProfileHandler = { ApiResult.Error(ErrorCode.VALIDATION_ERROR, "bad") }
        viewModel.updateEnergyUnit(EnergyUnit.KJ)
        advanceUntilIdle()
        val failed = viewModel.state.value
        assertEquals(EnergyUnit.KCAL, failed.energyUnit)
        assertEquals("Check the details and try again.", failed.notice)
        assertTrue(failed.noticeIsError)
    }

    @Test
    fun appearanceReportsLoadFailuresAndRetries() = runTest(mainRule.dispatcher) {
        val gateway = FakeSettingsGateway()
        gateway.meFlow.value = Loadable.Error(LoadErrorKind.OFFLINE)
        val viewModel = AppearanceViewModel(gateway, FakeAppearanceStore())
        advanceUntilIdle()
        var state = viewModel.state.value
        assertFalse(state.loading)
        assertTrue(state.isStale)
        assertTrue(state.loadError.orEmpty().contains("offline", ignoreCase = true))

        gateway.meFlow.value = Loadable.Error(LoadErrorKind.API, ErrorCode.INTERNAL_ERROR, "Server down")
        viewModel.retry()
        advanceUntilIdle()
        state = viewModel.state.value
        assertEquals("Server down", state.loadError)

        gateway.meFlow.value = Loadable.Empty
        viewModel.retry()
        advanceUntilIdle()
        assertEquals("Couldn't load your energy unit setting.", viewModel.state.value.loadError)

        gateway.meFlow.value = Loadable.Content(sampleMe(energyUnit = EnergyUnit.KCAL), isStale = false)
        viewModel.retry()
        advanceUntilIdle()
        state = viewModel.state.value
        assertNull(state.loadError)
        assertFalse(state.loading)
        assertEquals(EnergyUnit.KCAL, state.energyUnit)
    }
}
