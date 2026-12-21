package nz.fuelstride.app.feature.settings

import androidx.lifecycle.ViewModel
import androidx.lifecycle.viewModelScope
import kotlinx.coroutines.ExperimentalCoroutinesApi
import kotlinx.coroutines.flow.MutableStateFlow
import kotlinx.coroutines.flow.SharingStarted
import kotlinx.coroutines.flow.StateFlow
import kotlinx.coroutines.flow.flatMapLatest
import kotlinx.coroutines.flow.map
import kotlinx.coroutines.flow.stateIn
import kotlinx.coroutines.flow.update
import nz.fuelstride.core.model.MeResponse
import nz.fuelstride.core.repository.LoadErrorKind
import nz.fuelstride.core.repository.Loadable

internal sealed interface SettingsHomeUiState {
    data object Loading : SettingsHomeUiState

    data class Content(val email: String, val isStale: Boolean) : SettingsHomeUiState

    data object Offline : SettingsHomeUiState

    data class Error(val message: String) : SettingsHomeUiState
}

@OptIn(ExperimentalCoroutinesApi::class)
internal class SettingsHomeViewModel(private val gateway: SettingsGateway) : ViewModel() {
    private val reload = MutableStateFlow(0)

    val state: StateFlow<SettingsHomeUiState> = reload.flatMapLatest { gateway.me() }
        .map(::toState)
        .stateIn(viewModelScope, SharingStarted.Eagerly, SettingsHomeUiState.Loading)

    fun retry() {
        reload.update { it + 1 }
    }

    private fun toState(loadable: Loadable<MeResponse>): SettingsHomeUiState = when (loadable) {
        Loadable.Loading -> SettingsHomeUiState.Loading

        Loadable.Empty -> SettingsHomeUiState.Content(email = "", isStale = false)

        is Loadable.Error -> if (loadable.kind == LoadErrorKind.OFFLINE) {
            SettingsHomeUiState.Offline
        } else {
            SettingsHomeUiState.Error(loadable.message ?: "Could not load your account. Try again.")
        }

        is Loadable.Content -> SettingsHomeUiState.Content(
            email = loadable.data.user.email,
            isStale = loadable.isStale
        )
    }
}
