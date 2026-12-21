package nz.fuelstride.app.feature.onboarding

import androidx.lifecycle.ViewModel
import androidx.lifecycle.viewModelScope
import kotlinx.coroutines.flow.MutableStateFlow
import kotlinx.coroutines.flow.StateFlow
import kotlinx.coroutines.flow.asStateFlow
import kotlinx.coroutines.launch
import nz.fuelstride.core.model.ConnectionStatus
import nz.fuelstride.core.model.SourceId
import nz.fuelstride.core.model.UpdateConsentBody
import nz.fuelstride.core.network.ApiResult

data class ConsentSourceOption(val source: SourceId, val label: String, val description: String)

data class AiConsentUiState(
    val options: List<ConsentSourceOption> = emptyList(),
    val selected: Set<SourceId> = emptySet(),
    val loadingOptions: Boolean = true,
    val optionsError: String? = null,
    val isSaving: Boolean = false,
    val errorMessage: String? = null
)

private val BaseConsentOptions: List<ConsentSourceOption> = listOf(
    ConsentSourceOption(
        source = SourceId.HEALTH_CONNECT,
        label = "Health Connect",
        description = "Workouts, heart rate, sleep, steps, weight and energy from Health Connect."
    ),
    ConsentSourceOption(
        source = SourceId.FILE_IMPORT,
        label = "Imported files",
        description = "Workouts from FIT, GPX and TCX files you import."
    )
)

private val ConsentCloudSources: List<SourceId> = listOf(
    SourceId.OURA,
    SourceId.WHOOP,
    SourceId.POLAR,
    SourceId.WITHINGS,
    SourceId.GOOGLE_HEALTH,
    SourceId.GARMIN
)

/** AI consent: what is sent, to whom, a toggle per source, and a clear "not now". */
class AiConsentViewModel(
    private val gateway: OnboardingGateway,
    private val progressRepository: OnboardingProgressRepository,
    private val onNext: () -> Unit
) : ViewModel() {
    private val mutableState = MutableStateFlow(AiConsentUiState())

    val state: StateFlow<AiConsentUiState> = mutableState.asStateFlow()

    init {
        loadOptions()
    }

    fun toggle(source: SourceId, checked: Boolean) {
        val current = mutableState.value
        val next = if (checked) current.selected + source else current.selected - source
        mutableState.value = current.copy(selected = next, errorMessage = null)
        progressRepository.update { it.copy(aiSources = next, aiSourcesTouched = true) }
    }

    fun retryOptions() {
        loadOptions()
    }

    fun enableAi() {
        val current = mutableState.value
        if (current.isSaving || current.selected.isEmpty()) return
        val ordered = current.options.map { it.source }.filter { it in current.selected }
        submit(UpdateConsentBody(aiProcessing = true, aiSources = ordered)) { progress ->
            progress.copy(aiConsentOn = true, aiSources = current.selected)
        }
    }

    fun notNow() {
        if (mutableState.value.isSaving) return
        submit(UpdateConsentBody(aiProcessing = false, aiSources = emptyList())) { progress ->
            progress.copy(aiConsentOn = false, aiSources = emptySet())
        }
    }

    private fun submit(body: UpdateConsentBody, onSaved: (OnboardingProgress) -> OnboardingProgress) {
        mutableState.value = mutableState.value.copy(isSaving = true, errorMessage = null)
        viewModelScope.launch {
            when (val result = gateway.updateConsent(body)) {
                is ApiResult.Success -> {
                    progressRepository.update(onSaved)
                    mutableState.value = mutableState.value.copy(isSaving = false)
                    onNext()
                }

                else -> mutableState.value = mutableState.value.copy(
                    isSaving = false,
                    errorMessage = onboardingFailureMessage(result)
                )
            }
        }
    }

    private fun loadOptions() {
        mutableState.value = mutableState.value.copy(loadingOptions = true, optionsError = null)
        viewModelScope.launch {
            val connections = gateway.connections()
            val cloudOptions = when (connections) {
                is ApiResult.Success ->
                    connections.data
                        .filter {
                            it.available &&
                                it.status == ConnectionStatus.CONNECTED &&
                                it.provider in ConsentCloudSources
                        }
                    .map { connection ->
                        val label = providerLabel(connection.provider)
                        ConsentSourceOption(
                            source = connection.provider,
                            label = label,
                            description = "Data you connect from $label."
                        )
                    }

                else -> emptyList()
            }
            val options = BaseConsentOptions + cloudOptions
            val saved = progressRepository.progress.value
            val selected = if (saved.aiSourcesTouched) {
                options.map { it.source }.filter { it in saved.aiSources }.toSet()
            } else {
                options.map { it.source }.toSet()
            }
            progressRepository.update { it.copy(aiSources = selected) }
            mutableState.value = mutableState.value.copy(
                options = options,
                selected = selected,
                loadingOptions = false,
                optionsError = if (connections is ApiResult.Success) null else onboardingFailureMessage(connections)
            )
        }
    }
}
