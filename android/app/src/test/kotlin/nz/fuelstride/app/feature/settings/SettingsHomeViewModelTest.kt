package nz.fuelstride.app.feature.settings

import kotlinx.coroutines.ExperimentalCoroutinesApi
import kotlinx.coroutines.test.advanceUntilIdle
import kotlinx.coroutines.test.runTest
import nz.fuelstride.core.model.ErrorCode
import nz.fuelstride.core.repository.LoadErrorKind
import nz.fuelstride.core.repository.Loadable
import org.junit.Assert.assertEquals
import org.junit.Assert.assertTrue
import org.junit.Rule
import org.junit.Test

@OptIn(ExperimentalCoroutinesApi::class)
class SettingsHomeViewModelTest {
    @get:Rule
    val mainRule = SettingsMainDispatcherRule()

    @Test
    fun homeShowsEveryStateAndRetries() = runTest(mainRule.dispatcher) {
        val gateway = FakeSettingsGateway()
        gateway.meFlow.value = Loadable.Loading
        val viewModel = SettingsHomeViewModel(gateway)
        assertEquals(SettingsHomeUiState.Loading, viewModel.state.value)

        gateway.meFlow.value = Loadable.Content(sampleMe(), isStale = true)
        advanceUntilIdle()
        val content = viewModel.state.value as SettingsHomeUiState.Content
        assertEquals("alex.tane@example.test", content.email)
        assertTrue(content.isStale)

        gateway.meFlow.value = Loadable.Error(LoadErrorKind.OFFLINE)
        viewModel.retry()
        advanceUntilIdle()
        assertEquals(SettingsHomeUiState.Offline, viewModel.state.value)

        gateway.meFlow.value = Loadable.Error(LoadErrorKind.API, ErrorCode.INTERNAL_ERROR, "Server problem")
        viewModel.retry()
        advanceUntilIdle()
        assertEquals(SettingsHomeUiState.Error("Server problem"), viewModel.state.value)

        gateway.meFlow.value = Loadable.Error(LoadErrorKind.API)
        viewModel.retry()
        advanceUntilIdle()
        assertEquals(
            SettingsHomeUiState.Error("Could not load your account. Try again."),
            viewModel.state.value
        )
    }
}
