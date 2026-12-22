package nz.fuelstride.app.feature.settings

import androidx.lifecycle.ViewModel
import androidx.lifecycle.viewModelScope
import kotlinx.coroutines.flow.MutableStateFlow
import kotlinx.coroutines.flow.StateFlow
import kotlinx.coroutines.flow.asStateFlow
import kotlinx.coroutines.launch
import nz.fuelstride.core.ai.redactSecret
import nz.fuelstride.core.model.AiKeySource
import nz.fuelstride.core.model.AiProvider
import nz.fuelstride.core.model.AiSettingsResponse
import nz.fuelstride.core.network.ApiResult

internal sealed interface AiKeyLoadState {
    data object Loading : AiKeyLoadState

    data class Content(val settings: AiSettingsResponse, val isStale: Boolean = false) : AiKeyLoadState

    data object Offline : AiKeyLoadState

    data class Error(val message: String) : AiKeyLoadState
}

internal data class AiKeyUiState(
    val load: AiKeyLoadState = AiKeyLoadState.Loading,
    val provider: AiProvider = AiProvider.GEMINI,
    val keyInput: String = "",
    val checking: Boolean = false,
    val errorMessage: String? = null,
    val successMessage: String? = null,
    val browserError: String? = null,
    val showRemoveConfirm: Boolean = false,
    val removing: Boolean = false,
    val removeError: String? = null
) {
    val settings: AiSettingsResponse? get() = (load as? AiKeyLoadState.Content)?.settings

    val canSubmit: Boolean get() = keyInput.isNotBlank() && !checking && !removing
}

/**
 * Drives the AI key screen and onboarding step.
 *
 * The typed or pasted key lives only in [AiKeyUiState.keyInput] until the save starts, and is
 * cleared from state before the request is sent. It is never stored, logged or put in an error.
 */
@Suppress("TooManyFunctions")
internal class AiKeyViewModel(private val gateway: AiKeyGateway) : ViewModel() {
    private val mutableState = MutableStateFlow(AiKeyUiState())
    val state: StateFlow<AiKeyUiState> = mutableState.asStateFlow()

    private var providerChosenByPerson: Boolean = false

    init {
        load()
    }

    fun retry() {
        load()
    }

    fun selectProvider(provider: AiProvider) {
        val current = mutableState.value
        if (current.checking || current.removing || current.provider == provider) return
        providerChosenByPerson = true
        mutableState.value = current.copy(
            provider = provider,
            keyInput = "",
            errorMessage = null,
            successMessage = null,
            browserError = null
        )
    }

    fun onKeyChange(value: String) {
        val current = mutableState.value
        if (current.checking || current.removing) return
        mutableState.value = current.copy(
            keyInput = value,
            errorMessage = null,
            successMessage = null,
            browserError = null
        )
    }

    fun pasteKey(text: String?) {
        val current = mutableState.value
        if (current.checking || current.removing) return
        val pasted = text?.trim().orEmpty()
        if (pasted.isEmpty()) {
            mutableState.value = current.copy(
                errorMessage = "No key found on the clipboard. Copy your key, then paste again.",
                successMessage = null,
                browserError = null
            )
        } else {
            mutableState.value = current.copy(
                keyInput = pasted,
                errorMessage = null,
                successMessage = null,
                browserError = null
            )
        }
    }

    fun checkAndSave() {
        val current = mutableState.value
        if (current.checking || current.removing) return
        val key = current.keyInput.trim()
        if (key.isEmpty()) {
            mutableState.value = current.copy(
                errorMessage = "Paste or type your key first.",
                successMessage = null
            )
            return
        }
        val provider = current.provider
        mutableState.value = current.copy(
            keyInput = "",
            checking = true,
            errorMessage = null,
            successMessage = null,
            browserError = null
        )
        viewModelScope.launch {
            when (val result = gateway.updateAiKey(provider, key)) {
                is ApiResult.Success -> {
                    mutableState.value = mutableState.value.copy(
                        load = AiKeyLoadState.Content(result.data, isStale = false),
                        checking = false,
                        errorMessage = null,
                        successMessage = savedMessage(result.data)
                    )
                }

                is ApiResult.Offline -> {
                    mutableState.value = mutableState.value.copy(
                        checking = false,
                        errorMessage = "You're offline. Check your connection and try again."
                    )
                }

                is ApiResult.Error -> {
                    val message = result.message.ifBlank {
                        settingsFailureMessage(result, "Couldn't check your key. Try again.")
                    }
                    mutableState.value = mutableState.value.copy(
                        checking = false,
                        errorMessage = redactSecret(message, key)
                    )
                }
            }
        }
    }

    fun onBrowserOpenFailed(url: String) {
        mutableState.value = mutableState.value.copy(
            browserError = "Couldn't open your browser. Go to $url yourself."
        )
    }

    fun requestRemove() {
        val current = mutableState.value
        if (current.checking || current.removing) return
        if (current.settings?.source != AiKeySource.PERSONAL) return
        mutableState.value = current.copy(
            showRemoveConfirm = true,
            removeError = null,
            successMessage = null,
            errorMessage = null
        )
    }

    fun dismissRemove() {
        if (mutableState.value.removing) return
        mutableState.value = mutableState.value.copy(showRemoveConfirm = false, removeError = null)
    }

    fun confirmRemove() {
        val current = mutableState.value
        val content = current.load as? AiKeyLoadState.Content ?: return
        if (current.removing || current.checking) return
        mutableState.value = current.copy(removing = true, removeError = null, successMessage = null)
        viewModelScope.launch {
            when (val result = gateway.removeAiKey()) {
                is ApiResult.Success -> {
                    val cleared = content.settings.copy(
                        provider = null,
                        keySet = false,
                        keyHint = null,
                        source = AiKeySource.NONE,
                        updatedAt = null
                    )
                    mutableState.value = mutableState.value.copy(
                        load = AiKeyLoadState.Content(cleared, isStale = content.isStale),
                        removing = false,
                        showRemoveConfirm = false,
                        removeError = null,
                        successMessage = "Your key was removed."
                    )
                    when (val refreshed = gateway.aiSettings()) {
                        is ApiResult.Success -> {
                            mutableState.value = mutableState.value.copy(
                                load = AiKeyLoadState.Content(refreshed.data, isStale = false)
                            )
                        }

                        is ApiResult.Offline, is ApiResult.Error -> Unit
                    }
                }

                is ApiResult.Offline -> {
                    mutableState.value = mutableState.value.copy(
                        removing = false,
                        removeError = "You're offline. Check your connection and try again."
                    )
                }

                is ApiResult.Error -> {
                    mutableState.value = mutableState.value.copy(
                        removing = false,
                        removeError = settingsFailureMessage(result, "Couldn't remove your key. Try again.")
                    )
                }
            }
        }
    }

    override fun onCleared() {
        mutableState.value = mutableState.value.copy(keyInput = "")
        super.onCleared()
    }

    private fun load() {
        mutableState.value = mutableState.value.copy(load = AiKeyLoadState.Loading)
        viewModelScope.launch {
            when (val result = gateway.aiSettings()) {
                is ApiResult.Success -> {
                    val settings = result.data
                    val loadedProvider = settings.provider
                    val provider = if (providerChosenByPerson || loadedProvider == null) {
                        mutableState.value.provider
                    } else {
                        loadedProvider
                    }
                    mutableState.value = mutableState.value.copy(
                        load = AiKeyLoadState.Content(settings, isStale = false),
                        provider = provider,
                        errorMessage = null
                    )
                }

                is ApiResult.Offline -> {
                    mutableState.value = mutableState.value.copy(load = AiKeyLoadState.Offline)
                }

                is ApiResult.Error -> {
                    mutableState.value = mutableState.value.copy(
                        load = AiKeyLoadState.Error(
                            result.message.ifBlank {
                                settingsFailureMessage(result, "Couldn't load your AI settings. Try again.")
                            }
                        )
                    )
                }
            }
        }
    }

    private fun savedMessage(settings: AiSettingsResponse): String {
        val hint = settings.keyHint?.takeIf { it.isNotBlank() } ?: return "Key saved."
        return "Key saved. It ends in $hint."
    }
}
