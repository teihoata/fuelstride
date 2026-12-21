@file:Suppress("MagicNumber", "LongMethod", "TooManyFunctions", "LargeClass")

package nz.fuelstride.app.feature.onboarding

import kotlinx.coroutines.CompletableDeferred
import nz.fuelstride.core.model.JobAcceptedResponse
import nz.fuelstride.core.network.ApiResult
import org.junit.Assert.assertEquals
import org.junit.Assert.assertFalse
import org.junit.Assert.assertNull
import org.junit.Assert.assertTrue
import org.junit.Rule
import org.junit.Test

class FirstPlanViewModelTest {
    @get:Rule
    val mainDispatcherRule = MainDispatcherRule()

    private val gateway = FakeOnboardingGateway()

    private fun readyProgress(): OnboardingProgress = OnboardingProgress(
        step = OnboardingStep.FIRST_PLAN,
        goalId = "goal-1",
        goalTitle = "Auckland Half Marathon",
        aiConsentOn = true
    )

    @Test
    fun withoutAGoalTheOfferIsUnavailable() {
        val (repository, _) = testRepository(OnboardingProgress(step = OnboardingStep.FIRST_PLAN))
        var finished = 0
        val viewModel = FirstPlanViewModel(gateway, repository) { finished += 1 }

        assertFalse(viewModel.state.value.hasGoal)
        viewModel.generate()
        assertTrue(gateway.generatePlanCalls.isEmpty())

        viewModel.finish()
        assertEquals(1, finished)
    }

    @Test
    fun withAiOffTheOfferIsUnavailable() {
        val (repository, _) = testRepository(
            OnboardingProgress(step = OnboardingStep.FIRST_PLAN, goalId = "goal-1", aiConsentOn = false)
        )
        val viewModel = FirstPlanViewModel(gateway, repository) {}

        assertTrue(viewModel.state.value.hasGoal)
        assertFalse(viewModel.state.value.aiConsentOn)
        viewModel.generate()
        assertTrue(gateway.generatePlanCalls.isEmpty())
    }

    @Test
    fun generatingThePlanStartsAJobAndRemembersIt() {
        val (repository, store) = testRepository(readyProgress())
        val viewModel = FirstPlanViewModel(gateway, repository) {}

        viewModel.generate()

        assertEquals(listOf("goal-1"), gateway.generatePlanCalls)
        assertTrue(viewModel.state.value.started)
        assertFalse(viewModel.state.value.isGenerating)
        assertTrue(store.stored.firstPlanStarted)
        assertEquals("Auckland Half Marathon", viewModel.state.value.goalTitle)
    }

    @Test
    fun generatingShowsLoadingUntilTheJobStarts() {
        val gate = CompletableDeferred<ApiResult<JobAcceptedResponse>>()
        gateway.generatePlanHandler = { gate.await() }
        val (repository, _) = testRepository(readyProgress())
        val viewModel = FirstPlanViewModel(gateway, repository) {}

        viewModel.generate()

        assertTrue(viewModel.state.value.isGenerating)
        assertFalse(viewModel.state.value.started)

        gate.complete(ApiResult.Success(JobAcceptedResponse("job-1")))

        assertFalse(viewModel.state.value.isGenerating)
        assertTrue(viewModel.state.value.started)
    }

    @Test
    fun offlineGenerationShowsAnErrorAndCanRetry() {
        var fail = true
        gateway.generatePlanHandler = {
            if (fail) ApiResult.Offline else ApiResult.Success(JobAcceptedResponse("job-1"))
        }
        val (repository, _) = testRepository(readyProgress())
        val viewModel = FirstPlanViewModel(gateway, repository) {}

        viewModel.generate()

        assertTrue(viewModel.state.value.errorMessage.orEmpty().contains("offline", ignoreCase = true))
        assertFalse(viewModel.state.value.started)
        assertFalse(viewModel.state.value.isGenerating)

        fail = false
        viewModel.generate()

        assertNull(viewModel.state.value.errorMessage)
        assertTrue(viewModel.state.value.started)
        assertEquals(2, gateway.generatePlanCalls.size)
    }

    @Test
    fun changingTheGoalOrConsentAfterwardsUpdatesTheStep() {
        val (repository, _) = testRepository(readyProgress())
        val viewModel = FirstPlanViewModel(gateway, repository) {}

        repository.update {
            it.copy(goalId = "goal-2", goalTitle = "Cycle Taupo", aiConsentOn = false)
        }
        mainDispatcherRule.dispatcher.scheduler.advanceUntilIdle()

        assertEquals("Cycle Taupo", viewModel.state.value.goalTitle)
        assertFalse(viewModel.state.value.aiConsentOn)
        viewModel.generate()
        assertTrue(gateway.generatePlanCalls.isEmpty())

        repository.update { it.copy(aiConsentOn = true) }
        mainDispatcherRule.dispatcher.scheduler.advanceUntilIdle()
        viewModel.generate()

        assertEquals(listOf("goal-2"), gateway.generatePlanCalls)
    }

    @Test
    fun finishLeavesOnboarding() {
        val (repository, _) = testRepository(readyProgress())
        var finished = 0
        val viewModel = FirstPlanViewModel(gateway, repository) { finished += 1 }

        viewModel.finish()

        assertEquals(1, finished)
    }
}
