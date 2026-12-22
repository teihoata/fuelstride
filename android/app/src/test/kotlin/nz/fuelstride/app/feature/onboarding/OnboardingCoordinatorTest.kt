@file:Suppress("MagicNumber", "LongMethod", "TooManyFunctions", "LargeClass")

package nz.fuelstride.app.feature.onboarding

import nz.fuelstride.core.model.SourceId
import org.junit.Assert.assertEquals
import org.junit.Assert.assertFalse
import org.junit.Assert.assertTrue
import org.junit.Rule
import org.junit.Test

class OnboardingCoordinatorTest {
    @get:Rule
    val mainDispatcherRule = MainDispatcherRule()

    @Test
    fun startsOnTheSavedStep() {
        val (repository, _) = testRepository(OnboardingProgress(step = OnboardingStep.GOAL))
        val coordinator = OnboardingCoordinator(repository)

        assertEquals(OnboardingStep.GOAL, coordinator.step.value)
    }

    @Test
    fun nextAndBackMoveThroughStepsAndPersistThem() {
        val (repository, store) = testRepository()
        val coordinator = OnboardingCoordinator(repository)

        coordinator.next()
        assertEquals(OnboardingStep.SIGN_IN, coordinator.step.value)
        assertEquals(OnboardingStep.SIGN_IN, store.stored.step)
        assertEquals(OnboardingStep.SIGN_IN, repository.progress.value.step)

        assertTrue(coordinator.back())
        assertEquals(OnboardingStep.WELCOME, coordinator.step.value)
        assertEquals(OnboardingStep.WELCOME, store.stored.step)

        assertFalse(coordinator.back())
        assertEquals(OnboardingStep.WELCOME, coordinator.step.value)
    }

    @Test
    fun nextStopsAtTheLastStep() {
        val (repository, _) = testRepository(OnboardingProgress(step = OnboardingStep.FIRST_PLAN))
        val coordinator = OnboardingCoordinator(repository)

        coordinator.next()

        assertEquals(OnboardingStep.FIRST_PLAN, coordinator.step.value)
    }

    @Test
    fun finishMarksTheFlowDoneAndRemembersIt() {
        val (repository, store) = testRepository()
        val coordinator = OnboardingCoordinator(repository)

        assertFalse(coordinator.finished.value)
        coordinator.finish()
        assertTrue(coordinator.finished.value)
        assertTrue(repository.progress.value.completed)
        assertTrue(store.stored.completed)
        assertEquals(OnboardingStep.WELCOME, repository.progress.value.step)
    }

    @Test
    fun goToJumpsToAStep() {
        val (repository, store) = testRepository()
        val coordinator = OnboardingCoordinator(repository)

        coordinator.goTo(OnboardingStep.AI_CONSENT)

        assertEquals(OnboardingStep.AI_CONSENT, coordinator.step.value)
        assertEquals(OnboardingStep.AI_CONSENT, store.stored.step)
    }

    @Test
    fun aiKeyStepFollowsAiConsentAndCanBeSkipped() {
        val (repository, _) = testRepository(OnboardingProgress(step = OnboardingStep.AI_CONSENT))
        val coordinator = OnboardingCoordinator(repository)

        coordinator.next()
        assertEquals(OnboardingStep.AI_KEY, coordinator.step.value)

        coordinator.next()
        assertEquals(OnboardingStep.FIRST_SYNC, coordinator.step.value)
    }

    @Test
    fun welcomeViewModelContinues() {
        var continued = 0
        val viewModel = WelcomeViewModel { continued += 1 }

        viewModel.continueToSignIn()

        assertEquals(1, continued)
    }

    @Test
    fun repositoryPersistsEveryChange() {
        val (repository, store) = testRepository()

        repository.update {
            it.copy(
                step = OnboardingStep.FIRST_PLAN,
                email = "alex.tane@example.test",
                signedIn = true,
                goalId = "goal-1",
                aiConsentOn = true,
                aiSources = setOf(SourceId.HEALTH_CONNECT)
            )
        }

        assertEquals(OnboardingStep.FIRST_PLAN, store.stored.step)
        assertEquals("alex.tane@example.test", store.stored.email)
        assertTrue(store.stored.signedIn)
        assertEquals("goal-1", store.stored.goalId)
        assertEquals(setOf(SourceId.HEALTH_CONNECT), store.stored.aiSources)
        assertTrue(store.saveCount >= 1)
    }
}
