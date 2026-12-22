package nz.fuelstride.app.feature.onboarding

import androidx.lifecycle.ViewModel
import androidx.lifecycle.viewModelScope
import kotlinx.coroutines.flow.MutableStateFlow
import kotlinx.coroutines.flow.SharingStarted
import kotlinx.coroutines.flow.StateFlow
import kotlinx.coroutines.flow.asStateFlow
import kotlinx.coroutines.flow.map
import kotlinx.coroutines.flow.stateIn

/** Moves through the onboarding steps and remembers where the person is. */
class OnboardingCoordinator(private val progressRepository: OnboardingProgressRepository) : ViewModel() {
    val step: StateFlow<OnboardingStep> = progressRepository.progress
        .map { it.step }
        .stateIn(
            scope = viewModelScope,
            started = SharingStarted.Eagerly,
            initialValue = progressRepository.progress.value.step
        )

    private val mutableFinished = MutableStateFlow(false)

    val finished: StateFlow<Boolean> = mutableFinished.asStateFlow()

    fun goTo(step: OnboardingStep) {
        progressRepository.update { it.copy(step = step) }
    }

    fun next() {
        val current = step.value
        val next = OnboardingStep.entries.getOrNull(current.ordinal + 1) ?: return
        goTo(next)
    }

    fun back(): Boolean {
        val previous = OnboardingStep.entries.getOrNull(step.value.ordinal - 1) ?: return false
        goTo(previous)
        return true
    }

    fun finish() {
        progressRepository.complete()
        mutableFinished.value = true
    }
}

/** The welcome step. Its only action is to move on to sign in. */
class WelcomeViewModel(private val onContinue: () -> Unit) : ViewModel() {
    fun continueToSignIn() {
        onContinue()
    }
}
