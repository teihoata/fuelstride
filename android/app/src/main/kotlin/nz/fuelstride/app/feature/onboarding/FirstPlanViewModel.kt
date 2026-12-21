package nz.fuelstride.app.feature.onboarding

import androidx.lifecycle.ViewModel
import androidx.lifecycle.viewModelScope
import kotlinx.coroutines.flow.MutableStateFlow
import kotlinx.coroutines.flow.SharingStarted
import kotlinx.coroutines.flow.StateFlow
import kotlinx.coroutines.flow.combine
import kotlinx.coroutines.flow.stateIn
import kotlinx.coroutines.launch
import nz.fuelstride.core.network.ApiResult

data class FirstPlanUiState(
    val goalTitle: String? = null,
    val hasGoal: Boolean = false,
    val aiConsentOn: Boolean = false,
    val isGenerating: Boolean = false,
    val started: Boolean = false,
    val errorMessage: String? = null
)

private data class FirstPlanLocalState(
    val isGenerating: Boolean = false,
    val started: Boolean = false,
    val errorMessage: String? = null
)

/** Offer to generate the first plan, or move on to Today. */
class FirstPlanViewModel(
    private val gateway: OnboardingGateway,
    private val progressRepository: OnboardingProgressRepository,
    private val onFinished: () -> Unit
) : ViewModel() {
    private val localStorage = MutableStateFlow(FirstPlanLocalState())

    val state: StateFlow<FirstPlanUiState> = combine(
        progressRepository.progress,
        localStorage
    ) { progress, local ->
        FirstPlanUiState(
            goalTitle = progress.goalTitle.takeIf { progress.goalId != null },
            hasGoal = progress.goalId != null,
            aiConsentOn = progress.aiConsentOn == true,
            isGenerating = local.isGenerating,
            started = local.started,
            errorMessage = local.errorMessage
        )
    }.stateIn(
        scope = viewModelScope,
        started = SharingStarted.Eagerly,
        initialValue = stateFrom(progressRepository.progress.value, localStorage.value)
    )

    fun generate() {
        val progress = progressRepository.progress.value
        val id = progress.goalId
        val local = localStorage.value
        if (local.isGenerating || id == null || progress.aiConsentOn != true) return
        localStorage.value = local.copy(isGenerating = true, errorMessage = null)
        viewModelScope.launch {
            when (val result = gateway.generatePlan(id)) {
                is ApiResult.Success -> {
                    progressRepository.update { it.copy(firstPlanStarted = true) }
                    localStorage.value = localStorage.value.copy(isGenerating = false, started = true)
                }

                else -> localStorage.value = localStorage.value.copy(
                    isGenerating = false,
                    errorMessage = onboardingFailureMessage(result)
                )
            }
        }
    }

    fun finish() {
        onFinished()
    }

    private companion object {
        fun stateFrom(progress: OnboardingProgress, local: FirstPlanLocalState): FirstPlanUiState =
            FirstPlanUiState(
                goalTitle = progress.goalTitle.takeIf { progress.goalId != null },
                hasGoal = progress.goalId != null,
                aiConsentOn = progress.aiConsentOn == true,
                isGenerating = local.isGenerating,
                started = local.started,
                errorMessage = local.errorMessage
            )
    }
}
