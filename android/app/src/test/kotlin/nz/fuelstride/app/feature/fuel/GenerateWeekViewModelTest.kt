@file:OptIn(kotlinx.coroutines.ExperimentalCoroutinesApi::class)

package nz.fuelstride.app.feature.fuel

import kotlinx.coroutines.CompletableDeferred
import kotlinx.coroutines.test.advanceUntilIdle
import kotlinx.serialization.json.JsonPrimitive
import nz.fuelstride.core.model.ApiError
import nz.fuelstride.core.model.ErrorCode
import nz.fuelstride.core.model.JobAcceptedResponse
import nz.fuelstride.core.model.JobStatus
import nz.fuelstride.core.model.ProposalListResponse
import nz.fuelstride.core.model.ProposalStatus
import nz.fuelstride.core.network.ApiResult
import nz.fuelstride.core.repository.LoadErrorKind
import nz.fuelstride.core.repository.Loadable
import org.junit.Assert.assertEquals
import org.junit.Assert.assertFalse
import org.junit.Assert.assertNull
import org.junit.Assert.assertTrue
import org.junit.Test

class GenerateWeekViewModelTest {
    @Test
    fun loadsPreferencesIntoASummaryForTheCurrentWeek() = runFuelTest {
        val repository = FakeFuelRepository()
        val viewModel = GenerateWeekViewModel(repository, today = { java.time.LocalDate.parse("2026-12-23") })
        val state = viewModel.state.value as GenerateWeekUiState.Preferences
        assertEquals("2026-12-21", state.weekStart)
        assertEquals("2026-12-27", state.weekEnd)
        assertEquals("Vegetarian", state.summary.pattern)
        assertEquals("Peanuts, Sesame", state.summary.allergens)
        assertEquals("mushrooms", state.summary.dislikes)
        assertEquals("Confident", state.summary.cookingSkill)
        assertEquals(30, state.summary.maxWeeknightMinutes)
        assertEquals(2, state.summary.householdSize)
    }

    @Test
    fun showsLoadingPreferences() = runFuelTest {
        val repository = FakeFuelRepository().apply { profileValue = Loadable.Loading }
        val viewModel = GenerateWeekViewModel(repository, today = { testToday })
        assertEquals(GenerateWeekUiState.LoadingPreferences, viewModel.state.value)
    }

    @Test
    fun showsEmptyWhenThereIsNoProfile() = runFuelTest {
        val repository = FakeFuelRepository().apply { profileValue = Loadable.Empty }
        val viewModel = GenerateWeekViewModel(repository, today = { testToday })
        assertEquals(GenerateWeekUiState.Empty, viewModel.state.value)
    }

    @Test
    fun showsPreferenceErrorsAndRetries() = runFuelTest {
        val repository = FakeFuelRepository().apply {
            profileValue = Loadable.Error(LoadErrorKind.API, ErrorCode.INTERNAL_ERROR, "Profile unavailable")
        }
        val viewModel = GenerateWeekViewModel(repository, today = { testToday })
        assertEquals(GenerateWeekUiState.Error("Profile unavailable"), viewModel.state.value)
        repository.profileValue = Loadable.Content(sampleMe, isStale = false)
        viewModel.retry()
        assertTrue(viewModel.state.value is GenerateWeekUiState.Preferences)
        assertEquals(2, repository.profileRequests)
    }

    @Test
    fun showsOfflineWhileLoadingPreferences() = runFuelTest {
        val repository = FakeFuelRepository().apply {
            profileValue = Loadable.Error(LoadErrorKind.OFFLINE)
        }
        val viewModel = GenerateWeekViewModel(repository, today = { testToday })
        assertEquals(GenerateWeekUiState.Offline, viewModel.state.value)
    }

    @Test
    fun generatesThenReviewsTheProposal() = runFuelTest {
        val repository = FakeFuelRepository().apply {
            jobResults = ArrayDeque(
                listOf(
                    ApiResult.Success(sampleJob(status = JobStatus.RUNNING)),
                    ApiResult.Success(sampleJob(status = JobStatus.SUCCEEDED))
                )
            )
        }
        val viewModel = GenerateWeekViewModel(repository, today = { testToday })
        viewModel.generate()
        assertEquals(GenerateWeekUiState.Generating("2026-12-21"), viewModel.state.value)
        assertEquals(listOf("2026-12-21"), repository.generateCalls)
        assertEquals(listOf("job-1"), repository.jobCalls)
        advanceUntilIdle()
        val review = viewModel.state.value as GenerateWeekUiState.Review
        assertEquals("proposal-1", review.proposal.id)
        assertEquals(sampleMealPlan, review.plan)
        assertEquals("2026-12-21", review.weekStart)
        assertEquals("Overnight oats with berries", review.recipeTitles["recipe-oats"])
        assertEquals("Avocado toast", review.recipeTitles["recipe-toast"])
        assertFalse(review.submitting)
        assertEquals(2, repository.jobCalls.size)
    }

    @Test
    fun reportsAFailedJob() = runFuelTest {
        val repository = FakeFuelRepository().apply {
            jobResults = ArrayDeque(
                listOf(ApiResult.Success(sampleJob(status = JobStatus.FAILED, error = "Meal plan was invalid")))
            )
        }
        val viewModel = GenerateWeekViewModel(repository, today = { testToday })
        viewModel.generate()
        advanceUntilIdle()
        assertEquals(GenerateWeekUiState.Failed("Meal plan was invalid"), viewModel.state.value)
    }

    @Test
    fun reportsAFailureWithNoMessage() = runFuelTest {
        val repository = FakeFuelRepository().apply {
            jobResults = ArrayDeque(
                listOf(ApiResult.Success(sampleJob(status = JobStatus.FAILED)))
            )
        }
        val viewModel = GenerateWeekViewModel(repository, today = { testToday })
        viewModel.generate()
        advanceUntilIdle()
        assertEquals(
            GenerateWeekUiState.Failed("The week could not be generated. Try again."),
            viewModel.state.value
        )
    }

    @Test
    fun reportsOfflineWhileGenerating() = runFuelTest {
        val startOffline = FakeFuelRepository().apply { generateResult = ApiResult.Offline }
        val startVm = GenerateWeekViewModel(startOffline, today = { testToday })
        startVm.generate()
        advanceUntilIdle()
        val failedStart = startVm.state.value as GenerateWeekUiState.Failed
        assertTrue(failedStart.offline)

        val pollOffline = FakeFuelRepository().apply {
            jobResults = ArrayDeque(listOf(ApiResult.Offline))
        }
        val pollVm = GenerateWeekViewModel(pollOffline, today = { testToday })
        pollVm.generate()
        advanceUntilIdle()
        val failedPoll = pollVm.state.value as GenerateWeekUiState.Failed
        assertTrue(failedPoll.offline)
    }

    @Test
    fun reportsGenerationStartErrors() = runFuelTest {
        val repository = FakeFuelRepository().apply {
            generateResult = ApiResult.Error(ErrorCode.FEATURE_UNAVAILABLE, "AI features are off.")
        }
        val viewModel = GenerateWeekViewModel(repository, today = { testToday })
        viewModel.generate()
        advanceUntilIdle()
        assertEquals(
            GenerateWeekUiState.Failed("AI features are off.", aiUnavailable = true),
            viewModel.state.value
        )
    }

    @Test
    fun failedJobWithFeatureUnavailableMarksTheStateAsNeedingAi() = runFuelTest {
        val repository = FakeFuelRepository().apply {
            jobResults = ArrayDeque(
                listOf(
                    ApiResult.Success(
                        sampleJob(status = JobStatus.FAILED).copy(
                            error = ApiError(
                                ErrorCode.FEATURE_UNAVAILABLE,
                                "Meal-plan generation is not configured."
                            )
                        )
                    )
                )
            )
        }
        val viewModel = GenerateWeekViewModel(repository, today = { testToday })
        viewModel.generate()
        advanceUntilIdle()
        val failed = viewModel.state.value as GenerateWeekUiState.Failed
        assertTrue(failed.aiUnavailable)
    }

    @Test
    fun reportsAPollingError() = runFuelTest {
        val repository = FakeFuelRepository().apply {
            jobResults = ArrayDeque(listOf(ApiResult.Error(ErrorCode.INTERNAL_ERROR, "Job lookup failed")))
        }
        val viewModel = GenerateWeekViewModel(repository, today = { testToday })
        viewModel.generate()
        advanceUntilIdle()
        assertEquals(GenerateWeekUiState.Failed("Job lookup failed"), viewModel.state.value)
    }

    @Test
    fun timesOutWhenTheJobNeverFinishes() = runFuelTest {
        val repository = FakeFuelRepository().apply {
            jobResults = ArrayDeque(listOf(ApiResult.Success(sampleJob(status = JobStatus.RUNNING))))
        }
        val viewModel = GenerateWeekViewModel(repository, today = { testToday })
        viewModel.generate()
        advanceUntilIdle()
        assertEquals(
            GenerateWeekUiState.Failed("Generating your week took too long. Try again."),
            viewModel.state.value
        )
    }

    @Test
    fun failsWhenNoPendingProposalExists() = runFuelTest {
        val repository = FakeFuelRepository().apply {
            proposalsValue = Loadable.Content(ProposalListResponse(emptyList(), null), isStale = false)
        }
        val viewModel = GenerateWeekViewModel(repository, today = { testToday })
        viewModel.generate()
        advanceUntilIdle()
        assertEquals(
            GenerateWeekUiState.Failed("No meal plan proposal was ready. Try again."),
            viewModel.state.value
        )
    }

    @Test
    fun ignoresProposalsOfOtherKinds() = runFuelTest {
        val repository = FakeFuelRepository().apply {
            proposalsValue = Loadable.Content(
                ProposalListResponse(
                    items = listOf(
                        sampleProposal(id = "training", kind = nz.fuelstride.core.model.ProposalKind.TRAINING_PLAN)
                    ),
                    nextCursor = null
                ),
                isStale = false
            )
        }
        val viewModel = GenerateWeekViewModel(repository, today = { testToday })
        viewModel.generate()
        advanceUntilIdle()
        assertTrue(viewModel.state.value is GenerateWeekUiState.Failed)
    }

    @Test
    fun reportsProposalLoadErrorsAndOffline() = runFuelTest {
        val api = FakeFuelRepository().apply {
            proposalsValue = Loadable.Error(LoadErrorKind.API, message = "Proposal list failed")
        }
        val apiVm = GenerateWeekViewModel(api, today = { testToday })
        apiVm.generate()
        advanceUntilIdle()
        assertEquals(GenerateWeekUiState.Failed("Proposal list failed"), apiVm.state.value)

        val offline = FakeFuelRepository().apply {
            proposalsValue = Loadable.Error(LoadErrorKind.OFFLINE)
        }
        val offlineVm = GenerateWeekViewModel(offline, today = { testToday })
        offlineVm.generate()
        advanceUntilIdle()
        val failed = offlineVm.state.value as GenerateWeekUiState.Failed
        assertTrue(failed.offline)
    }

    @Test
    fun picksThePendingProposalForTheGeneratedWeek() = runFuelTest {
        val olderPlan = sampleMealPlan.copy(id = "plan-older", weekStart = "2026-12-14")
        val repository = FakeFuelRepository().apply {
            proposalsValue = Loadable.Content(
                ProposalListResponse(
                    items = listOf(
                        sampleProposal(id = "proposal-older", payload = encodePlanPayload(olderPlan)),
                        sampleProposal(id = "proposal-current")
                    ),
                    nextCursor = null
                ),
                isStale = false
            )
        }
        val viewModel = GenerateWeekViewModel(repository, today = { testToday })
        viewModel.generate()
        advanceUntilIdle()
        val review = viewModel.state.value as GenerateWeekUiState.Review
        assertEquals("proposal-current", review.proposal.id)
        assertEquals("2026-12-21", review.weekStart)
        assertEquals("plan-1", review.plan?.id)
    }

    @Test
    fun fallsBackToAPendingProposalFromAnotherWeekAndShowsItsWeek() = runFuelTest {
        val olderPlan = sampleMealPlan.copy(id = "plan-older", weekStart = "2026-12-14")
        val repository = FakeFuelRepository().apply {
            proposalsValue = Loadable.Content(
                ProposalListResponse(
                    items = listOf(sampleProposal(id = "proposal-older", payload = encodePlanPayload(olderPlan))),
                    nextCursor = null
                ),
                isStale = false
            )
        }
        val viewModel = GenerateWeekViewModel(repository, today = { testToday })
        viewModel.generate()
        advanceUntilIdle()
        val review = viewModel.state.value as GenerateWeekUiState.Review
        assertEquals("proposal-older", review.proposal.id)
        assertEquals("2026-12-14", review.weekStart)
        assertEquals("plan-older", review.plan?.id)
    }

    @Test
    fun reviewsAProposalWithAnUndecodablePayload() = runFuelTest {
        val repository = FakeFuelRepository().apply {
            proposalsValue = Loadable.Content(
                ProposalListResponse(listOf(sampleProposal(payload = JsonPrimitive("unknown"))), null),
                isStale = false
            )
        }
        val viewModel = GenerateWeekViewModel(repository, today = { testToday })
        viewModel.generate()
        advanceUntilIdle()
        val review = viewModel.state.value as GenerateWeekUiState.Review
        assertNull(review.plan)
        assertTrue(review.recipeTitles.isEmpty())
    }

    @Test
    fun acceptingTheProposalUpdatesTheState() = runFuelTest {
        val repository = FakeFuelRepository()
        val viewModel = GenerateWeekViewModel(repository, today = { testToday })
        viewModel.generate()
        advanceUntilIdle()
        val gate = CompletableDeferred<Unit>()
        repository.acceptGate = gate
        viewModel.accept()
        val submitting = viewModel.state.value as GenerateWeekUiState.Review
        assertTrue(submitting.submitting)
        gate.complete(Unit)
        advanceUntilIdle()
        assertEquals(GenerateWeekUiState.Accepted("plan-1"), viewModel.state.value)
        assertEquals(listOf("proposal-1"), repository.acceptCalls)
    }

    @Test
    fun acceptingOfflineIsReportedAsSavedOffline() = runFuelTest {
        val repository = FakeFuelRepository().apply { acceptResult = ApiResult.Offline }
        val viewModel = GenerateWeekViewModel(repository, today = { testToday })
        viewModel.generate()
        advanceUntilIdle()
        viewModel.accept()
        advanceUntilIdle()
        assertEquals(GenerateWeekUiState.Accepted("plan-1", savedOffline = true), viewModel.state.value)
    }

    @Test
    fun acceptErrorStaysInReview() = runFuelTest {
        val repository = FakeFuelRepository().apply {
            acceptResult = ApiResult.Error(ErrorCode.CONFLICT, "This proposal was already handled.")
        }
        val viewModel = GenerateWeekViewModel(repository, today = { testToday })
        viewModel.generate()
        advanceUntilIdle()
        viewModel.accept()
        advanceUntilIdle()
        val review = viewModel.state.value as GenerateWeekUiState.Review
        assertFalse(review.submitting)
        assertEquals("This proposal was already handled.", review.errorMessage)
    }

    @Test
    fun rejectingTheProposalClearsIt() = runFuelTest {
        val repository = FakeFuelRepository()
        val viewModel = GenerateWeekViewModel(repository, today = { testToday })
        viewModel.generate()
        advanceUntilIdle()
        val gate = CompletableDeferred<Unit>()
        repository.rejectGate = gate
        viewModel.reject()
        assertTrue((viewModel.state.value as GenerateWeekUiState.Review).submitting)
        gate.complete(Unit)
        advanceUntilIdle()
        assertEquals(GenerateWeekUiState.Rejected, viewModel.state.value)
        assertEquals(listOf("proposal-1"), repository.rejectCalls)
    }

    @Test
    fun rejectErrorStaysInReview() = runFuelTest {
        val repository = FakeFuelRepository().apply {
            rejectResult = ApiResult.Error(ErrorCode.NOT_FOUND, "Proposal not found")
        }
        val viewModel = GenerateWeekViewModel(repository, today = { testToday })
        viewModel.generate()
        advanceUntilIdle()
        viewModel.reject()
        advanceUntilIdle()
        val review = viewModel.state.value as GenerateWeekUiState.Review
        assertEquals("Proposal not found", review.errorMessage)
    }

    @Test
    fun cancellingReturnsToPreferences() = runFuelTest {
        val repository = FakeFuelRepository().apply {
            jobResults = ArrayDeque(listOf(ApiResult.Success(sampleJob(status = JobStatus.RUNNING))))
        }
        val viewModel = GenerateWeekViewModel(repository, today = { testToday })
        viewModel.generate()
        assertEquals(GenerateWeekUiState.Generating("2026-12-21"), viewModel.state.value)
        viewModel.cancelGeneration()
        advanceUntilIdle()
        assertTrue(viewModel.state.value is GenerateWeekUiState.Preferences)
        assertEquals(2, repository.profileRequests)
    }

    @Test
    fun startingAgainAndRetryingAGeneration() = runFuelTest {
        val repository = FakeFuelRepository()
        val viewModel = GenerateWeekViewModel(repository, today = { testToday })
        viewModel.generate()
        advanceUntilIdle()
        viewModel.reject()
        advanceUntilIdle()
        assertEquals(GenerateWeekUiState.Rejected, viewModel.state.value)
        viewModel.startAgain()
        advanceUntilIdle()
        assertTrue(viewModel.state.value is GenerateWeekUiState.Preferences)

        val failing = FakeFuelRepository().apply { generateResult = ApiResult.Offline }
        val failingVm = GenerateWeekViewModel(failing, today = { testToday })
        failingVm.generate()
        advanceUntilIdle()
        assertTrue(failingVm.state.value is GenerateWeekUiState.Failed)
        failing.generateResult = ApiResult.Success(JobAcceptedResponse("job-2"))
        failing.jobResults = ArrayDeque(listOf(ApiResult.Success(sampleJob(status = JobStatus.SUCCEEDED))))
        failingVm.retry()
        advanceUntilIdle()
        assertTrue(failingVm.state.value is GenerateWeekUiState.Review)
        assertEquals(listOf("2026-12-21", "2026-12-21"), failing.generateCalls)
    }
}
