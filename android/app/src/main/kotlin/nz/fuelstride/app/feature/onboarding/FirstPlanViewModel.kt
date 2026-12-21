package nz.fuelstride.app.feature.onboarding

import androidx.lifecycle.ViewModel
import androidx.lifecycle.viewModelScope
import kotlinx.coroutines.flow.MutableStateFlow
import kotlinx.coroutines.flow.StateFlow
import kotlinx.coroutines.flow.asStateFlow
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

/** Offer to generate the first plan, or move on to Today. */
class FirstPlanViewModel(
    private val gateway: OnboardingGateway,
    private val progressRepository: OnboardingProgressRepository,
    private val onFinished: () -> Unit
) : ViewModel() {
    private val goalId: String? = progressRepository.progress.value.goalId

    private val mutableState = MutableStateFlow(
        progressRepository.progress.value.let { progress ->
            FirstPlanUiState(
                goalTitle = progress.goalTitle.takeIf { progress.goalId != null },
                hasGoal = progress.goalId != null,
                aiConsentOn = progress.aiConsentOn == true
            )
        }
    )

    val state: StateFlow<FirstPlanUiState> = mutableState.asStateFlow()

    fun generate() {
        val current = mutableState.value
        val id = goalId
        if (current.isGenerating || id == null || !current.aiConsentOn) return
        mutableState.value = current.copy(isGenerating = true, errorMessage = null)
        viewModelScope.launch {
            when (val result = gateway.generatePlan(id)) {
                is ApiResult.Success -> {
                    progressRepository.update { it.copy(firstPlanStarted = true) }
                    mutableState.value = mutableState.value.copy(isGenerating = false, started = true)
                }

                else -> mutableState.value = mutableState.value.copy(
                    isGenerating = false,
                    errorMessage = onboardingFailureMessage(result)
                )
            }
        }
    }

    fun finish() {
        onFinished()
    }
}
