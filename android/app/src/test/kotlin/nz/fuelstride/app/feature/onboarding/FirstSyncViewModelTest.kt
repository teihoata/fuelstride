@file:Suppress("MagicNumber", "LongMethod", "TooManyFunctions", "LargeClass")

package nz.fuelstride.app.feature.onboarding

import kotlinx.coroutines.flow.MutableSharedFlow
import kotlinx.coroutines.flow.flow
import org.junit.Assert.assertEquals
import org.junit.Assert.assertTrue
import org.junit.Rule
import org.junit.Test

class FirstSyncViewModelTest {
    @get:Rule
    val mainDispatcherRule = MainDispatcherRule()

    private val runner = FakeSyncRunner()

    private fun viewModel(onNext: () -> Unit = {}): FirstSyncViewModel =
        FirstSyncViewModel(runner, onNext)

    @Test
    fun emitsProgressThenDone() {
        val progress = MutableSharedFlow<SyncProgress>(extraBufferCapacity = 8)
        runner.flow = { progress }
        val viewModel = viewModel()

        progress.tryEmit(SyncProgress.Running(0.4f, "Uploading your workouts"))
        mainDispatcherRule.dispatcher.scheduler.advanceUntilIdle()

        assertEquals(SyncUiPhase.Running(0.4f, "Uploading your workouts"), viewModel.state.value.phase)

        progress.tryEmit(SyncProgress.Done(3))
        mainDispatcherRule.dispatcher.scheduler.advanceUntilIdle()

        assertEquals(SyncUiPhase.Done(3), viewModel.state.value.phase)
    }

    @Test
    fun runsOnStartAndFinishesWithDone() {
        runner.flow = {
            flow {
                emit(SyncProgress.Running(0.2f, "Syncing"))
                emit(SyncProgress.Done(0))
            }
        }

        val viewModel = viewModel()

        assertEquals(SyncUiPhase.Done(0), viewModel.state.value.phase)
    }

    @Test
    fun continueOnlyWorksAfterDone() {
        var next = 0
        runner.flow = {
            flow {
                emit(SyncProgress.Failed("failed"))
            }
        }
        val viewModel = viewModel { next += 1 }

        viewModel.continueToNext()
        assertEquals(0, next)

        runner.flow = { flowOfDone(1) }
        viewModel.retry()
        viewModel.continueToNext()

        assertEquals(1, next)
    }

    @Test
    fun failedSyncShowsMessageAndCanRetry() {
        runner.flow = {
            flow {
                emit(SyncProgress.Running(0.2f, "Syncing"))
                emit(SyncProgress.Failed("You're offline. We'll sync when you're back online."))
            }
        }
        val viewModel = viewModel()

        assertEquals(
            SyncUiPhase.Failed("You're offline. We'll sync when you're back online."),
            viewModel.state.value.phase
        )

        runner.flow = { flowOfDone(2) }
        viewModel.retry()

        assertEquals(SyncUiPhase.Done(2), viewModel.state.value.phase)
    }

    @Test
    fun aFlowThatEndsWithoutAnOutcomeCountsAsFailed() {
        runner.flow = {
            flow {
                emit(SyncProgress.Running(0.5f, "Halfway"))
            }
        }
        val viewModel = viewModel()

        val phase = viewModel.state.value.phase
        assertTrue(phase is SyncUiPhase.Failed)
        assertEquals("Sync didn't finish. Try again.", (phase as SyncUiPhase.Failed).message)
    }

    @Test
    fun anExceptionDuringSyncCountsAsFailed() {
        runner.flow = {
            flow {
                emit(SyncProgress.Running(0.1f, "Starting"))
                throw IllegalStateException("boom")
            }
        }
        val viewModel = viewModel()

        val phase = viewModel.state.value.phase
        assertTrue(phase is SyncUiPhase.Failed)
        assertEquals("Sync didn't finish. Try again.", (phase as SyncUiPhase.Failed).message)
    }

    @Test
    fun skipMovesOnWithoutWaitingForSync() {
        var next = 0
        runner.flow = {
            flow {
                emit(SyncProgress.Running(0.1f, "Syncing"))
                throw IllegalStateException("boom")
            }
        }
        val viewModel = viewModel { next += 1 }

        viewModel.skip()

        assertEquals(1, next)
    }

    @Test
    fun retryAfterFailureStartsANewRun() {
        var runs = 0
        runner.flow = {
            flow {
                runs += 1
                if (runs == 1) {
                    emit(SyncProgress.Failed("Try again"))
                } else {
                    emit(SyncProgress.Done(4))
                }
            }
        }
        val viewModel = viewModel()

        viewModel.retry()

        assertEquals(2, runs)
        assertEquals(SyncUiPhase.Done(4), viewModel.state.value.phase)
    }
}
