package nz.fuelstride.app.feature.settings

import androidx.lifecycle.ViewModel
import androidx.lifecycle.viewModelScope
import kotlinx.coroutines.flow.MutableStateFlow
import kotlinx.coroutines.flow.StateFlow
import kotlinx.coroutines.flow.asStateFlow
import kotlinx.coroutines.flow.first
import kotlinx.coroutines.launch
import nz.fuelstride.core.model.EnergyUnit
import nz.fuelstride.core.model.UpdateMeBody
import nz.fuelstride.core.network.ApiResult
import nz.fuelstride.core.repository.LoadErrorKind
import nz.fuelstride.core.repository.Loadable
import nz.fuelstride.design.Appearance
import nz.fuelstride.design.GeneratedTokens
import nz.fuelstride.design.ThemeSettings

internal data class AppearanceUiState(
    val theme: ThemeSettings = ThemeSettings(),
    val energyUnit: EnergyUnit = EnergyUnit.KJ,
    val loading: Boolean = true,
    val isStale: Boolean = false,
    val savingEnergyUnit: Boolean = false,
    val notice: String? = null,
    val noticeIsError: Boolean = false,
    val loadError: String? = null
)

@Suppress("TooManyFunctions")
internal class AppearanceViewModel(private val gateway: SettingsGateway, private val appearanceStore: AppearanceStore) :
    ViewModel() {
    private val mutableState = MutableStateFlow(AppearanceUiState(theme = appearanceStore.themeSettings.value))

    val state: StateFlow<AppearanceUiState> = mutableState.asStateFlow()

    init {
        viewModelScope.launch {
            appearanceStore.themeSettings.collect { theme ->
                mutableState.value = mutableState.value.copy(theme = theme)
            }
        }
        loadProfile()
    }

    fun updateSeed(seed: GeneratedTokens.Seed) {
        appearanceStore.setSeed(seed)
        mutableState.value = mutableState.value.copy(theme = mutableState.value.theme.copy(seed = seed))
    }

    fun updateAppearance(appearance: Appearance) {
        appearanceStore.setAppearance(appearance)
        mutableState.value = mutableState.value.copy(
            theme = mutableState.value.theme.copy(appearance = appearance)
        )
    }

    fun updateDynamicColor(enabled: Boolean) {
        appearanceStore.setDynamicColor(enabled)
        mutableState.value = mutableState.value.copy(
            theme = mutableState.value.theme.copy(dynamicColor = enabled)
        )
    }

    fun updateEnergyUnit(unit: EnergyUnit) {
        val current = mutableState.value
        if (current.loading || current.savingEnergyUnit || current.energyUnit == unit) return
        mutableState.value = current.copy(savingEnergyUnit = true, notice = null)
        viewModelScope.launch {
            when (val result = gateway.updateProfile(UpdateMeBody(energyUnit = unit))) {
                is ApiResult.Success -> {
                    mutableState.value = mutableState.value.copy(
                        energyUnit = unit,
                        savingEnergyUnit = false,
                        notice = "Energy unit saved.",
                        noticeIsError = false
                    )
                }

                is ApiResult.Offline -> {
                    mutableState.value = mutableState.value.copy(
                        energyUnit = unit,
                        savingEnergyUnit = false,
                        notice = "Saved offline. It will sync when you're back online.",
                        noticeIsError = false
                    )
                }

                is ApiResult.Error -> {
                    mutableState.value = mutableState.value.copy(
                        savingEnergyUnit = false,
                        notice = settingsFailureMessage(result, "Couldn't save your energy unit. Try again."),
                        noticeIsError = true
                    )
                }
            }
        }
    }

    fun retry() {
        loadProfile()
    }

    private fun loadProfile() {
        mutableState.value = mutableState.value.copy(loading = true, loadError = null, isStale = false)
        viewModelScope.launch {
            when (val loadable = gateway.me().first { it !is Loadable.Loading }) {
                Loadable.Empty -> {
                    mutableState.value = mutableState.value.copy(
                        loading = false,
                        loadError = "Couldn't load your energy unit setting.",
                        isStale = true
                    )
                }

                is Loadable.Error -> {
                    mutableState.value = mutableState.value.copy(
                        loading = false,
                        isStale = true,
                        loadError = if (loadable.kind == LoadErrorKind.OFFLINE) {
                            "You're offline. Your energy unit couldn't be loaded; appearance changes still apply."
                        } else {
                            loadable.message ?: "Couldn't load your energy unit setting."
                        }
                    )
                }

                is Loadable.Content -> {
                    mutableState.value = mutableState.value.copy(
                        loading = false,
                        energyUnit = loadable.data.profile.energyUnit,
                        isStale = loadable.isStale,
                        loadError = null
                    )
                }

                Loadable.Loading -> Unit
            }
        }
    }
}
