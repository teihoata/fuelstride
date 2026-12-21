@file:Suppress("TooGenericExceptionCaught", "SwallowedException")

package nz.fuelstride.app.feature.onboarding

import androidx.lifecycle.ViewModel
import androidx.lifecycle.viewModelScope
import kotlinx.coroutines.CancellationException
import kotlinx.coroutines.flow.MutableStateFlow
import kotlinx.coroutines.flow.StateFlow
import kotlinx.coroutines.flow.asStateFlow
import kotlinx.coroutines.launch

sealed interface SyncUiPhase {
    data object Idle : SyncUiPhase

    data class Running(val fraction: Float, val message: String) : SyncUiPhase

    data class Done(val uploaded: Int) : SyncUiPhase

    data class Failed(val message: String) : SyncUiPhase
}

data class FirstSyncUiState(val phase: SyncUiPhase = SyncUiPhase.Idle)

/** The first sync after setup, with progress, a retry on failure and a way past. */
class FirstSyncViewModel(
    private val syncRunner: OnboardingSyncRunner,
    private val onNext: () -> Unit
) : ViewModel() {
    private val mutableState = MutableStateFlow(FirstSyncUiState())

    val state: StateFlow<FirstSyncUiState> = mutableState.asStateFlow()

    init {
        startSync()
    }

    fun retry() {
        startSync()
    }

    fun skip() {
        onNext()
    }

    fun continueToNext() {
        if (mutableState.value.phase is SyncUiPhase.Done) onNext()
    }

    private fun startSync() {
        if (mutableState.value.phase is SyncUiPhase.Running) return
        mutableState.value = FirstSyncUiState(SyncUiPhase.Running(0f, "Starting sync"))
        viewModelScope.launch {
            var terminal = false
            try {
                syncRunner.run().collect { progress ->
                    when (progress) {
                        is SyncProgress.Running -> mutableState.value = FirstSyncUiState(
                            SyncUiPhase.Running(
                                fraction = progress.fraction.coerceIn(0f, 1f),
                                message = progress.message
                            )
                        )

                        is SyncProgress.Done -> {
                            terminal = true
                            mutableState.value = FirstSyncUiState(SyncUiPhase.Done(progress.uploaded))
                        }

                        is SyncProgress.Failed -> {
                            terminal = true
                            mutableState.value = FirstSyncUiState(SyncUiPhase.Failed(progress.message))
                        }
                    }
                }
            } catch (e: CancellationException) {
                throw e
            } catch (e: Exception) {
                terminal = true
                mutableState.value = FirstSyncUiState(SyncUiPhase.Failed("Sync didn't finish. Try again."))
            }
            if (!terminal && mutableState.value.phase !is SyncUiPhase.Failed) {
                mutableState.value = FirstSyncUiState(SyncUiPhase.Failed("Sync didn't finish. Try again."))
            }
        }
    }
}
