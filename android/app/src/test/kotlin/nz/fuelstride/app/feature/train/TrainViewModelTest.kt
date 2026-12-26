package nz.fuelstride.app.feature.train

import java.time.LocalDate
import kotlinx.coroutines.CompletableDeferred
import kotlinx.coroutines.flow.Flow
import kotlinx.coroutines.flow.flowOf
import kotlinx.serialization.json.JsonPrimitive
import kotlinx.serialization.json.encodeToJsonElement
import nz.fuelstride.core.model.ApiError
import nz.fuelstride.core.model.DailyResponse
import nz.fuelstride.core.model.ErrorCode
import nz.fuelstride.core.model.FitnessTrendResponse
import nz.fuelstride.core.model.FuelstrideJson
import nz.fuelstride.core.model.GeneratedBy
import nz.fuelstride.core.model.GoalCurrentResponse
import nz.fuelstride.core.model.Job
import nz.fuelstride.core.model.JobAcceptedResponse
import nz.fuelstride.core.model.JobStatus
import nz.fuelstride.core.model.OkResponse
import nz.fuelstride.core.model.PlannedWorkout
import nz.fuelstride.core.model.PlannedWorkoutMoveOptionsResponse
import nz.fuelstride.core.model.PlannedWorkoutStatus
import nz.fuelstride.core.model.Proposal
import nz.fuelstride.core.model.ProposalListResponse
import nz.fuelstride.core.model.ProposalStatus
import nz.fuelstride.core.model.TrainingInsightsResponse
import nz.fuelstride.core.model.TrainingPlan
import nz.fuelstride.core.model.UpdatePlannedWorkoutRequest
import nz.fuelstride.core.model.WorkoutListResponse
import nz.fuelstride.core.network.ApiResult
import nz.fuelstride.core.repository.LoadErrorKind
import nz.fuelstride.core.repository.Loadable
import org.junit.Assert.assertEquals
import org.junit.Assert.assertFalse
import org.junit.Assert.assertNull
import org.junit.Assert.assertTrue
import org.junit.Rule
import org.junit.Test

private fun <T> content(data: T, isStale: Boolean = false): Loadable.Content<T> = Loadable.Content(data, isStale)

private fun sampleJob(id: String, status: JobStatus, error: ApiError? = null): Job = Job(
    id = id,
    kind = "plan_generation",
    status = status,
    createdAt = "2026-12-21T00:00:00Z",
    error = error
)

internal class FakeTrainDataSource : TrainDataSource {
    var goalsFlow: Flow<Loadable<GoalCurrentResponse>> = flowOf(content(SampleData.currentGoal))
    var planFlow: Flow<Loadable<TrainingPlan>> = flowOf(content(SampleData.plan))
    var workoutsFlow: Flow<Loadable<WorkoutListResponse>> = flowOf(content(SampleData.workouts))
    var insightsFlow: Flow<Loadable<TrainingInsightsResponse>> = flowOf(content(SampleData.insights))
    var proposalsFlow: Flow<Loadable<ProposalListResponse>> = flowOf(content(SampleData.proposals))

    var generateResult: ApiResult<JobAcceptedResponse> = ApiResult.Success(JobAcceptedResponse("job1"))
    var jobHandler: suspend (String) -> ApiResult<Job> = { id ->
        ApiResult.Success(sampleJob(id, JobStatus.SUCCEEDED))
    }
    var proposalResult: ApiResult<List<Proposal>> = ApiResult.Success(listOf(SampleData.proposal))
    var acceptResult: ApiResult<Proposal> =
        ApiResult.Success(SampleData.proposal.copy(status = ProposalStatus.ACCEPTED))
    var rejectResult: ApiResult<Proposal> =
        ApiResult.Success(SampleData.proposal.copy(status = ProposalStatus.REJECTED))

    val generatedGoalIds = mutableListOf<String>()
    val polledJobIds = mutableListOf<String>()
    val acceptedProposalIds = mutableListOf<String>()
    val rejectedProposalIds = mutableListOf<String>()
    var planCalls: Int = 0

    override fun currentGoal(): Flow<Loadable<GoalCurrentResponse>> = goalsFlow

    override fun activePlan(): Flow<Loadable<TrainingPlan>> {
        planCalls += 1
        return planFlow
    }

    override fun workouts(): Flow<Loadable<WorkoutListResponse>> = workoutsFlow

    override fun insights(): Flow<Loadable<TrainingInsightsResponse>> = insightsFlow

    override fun pendingProposals(): Flow<Loadable<ProposalListResponse>> = proposalsFlow

    var fitnessFlow: Flow<Loadable<FitnessTrendResponse>> = flowOf(content(SampleData.fitness))
    var dailyFlow: Flow<Loadable<DailyResponse>> = flowOf(content(SampleData.trendDays))
    val trendRanges = mutableListOf<Pair<String, String>>()

    override fun fitnessTrend(from: String, to: String): Flow<Loadable<FitnessTrendResponse>> {
        trendRanges += from to to
        return fitnessFlow
    }

    override fun daily(from: String, to: String): Flow<Loadable<DailyResponse>> {
        trendRanges += from to to
        return dailyFlow
    }

    var updateResult: ApiResult<PlannedWorkout> =
        ApiResult.Success(SampleData.plannedToday.copy(status = PlannedWorkoutStatus.DONE))
    val updates = mutableListOf<UpdatePlannedWorkoutRequest>()

    override suspend fun updatePlannedWorkout(request: UpdatePlannedWorkoutRequest): ApiResult<PlannedWorkout> {
        updates += request
        return updateResult
    }

    var optionsResult: ApiResult<PlannedWorkoutMoveOptionsResponse> = ApiResult.Success(
        PlannedWorkoutMoveOptionsResponse(
            workoutId = SampleData.plannedToday.id,
            date = SampleData.plannedToday.date,
            dates = listOf("2026-12-24", "2026-12-28")
        )
    )
    var moveResult: (String) -> ApiResult<PlannedWorkout> = { date ->
        ApiResult.Success(SampleData.plannedToday.copy(date = date))
    }
    val moves = mutableListOf<String>()

    override suspend fun moveOptions(planId: String, workoutId: String) = optionsResult

    override suspend fun movePlannedWorkout(
        planId: String,
        workoutId: String,
        date: String
    ): ApiResult<PlannedWorkout> {
        moves += date
        return moveResult(date)
    }

    override suspend fun generatePlan(goalId: String): ApiResult<JobAcceptedResponse> {
        generatedGoalIds += goalId
        return generateResult
    }

    var stopResult: ApiResult<OkResponse> = ApiResult.Success(OkResponse(ok = true))
    val stoppedPlanIds = mutableListOf<String>()

    override suspend fun stopPlan(planId: String): ApiResult<OkResponse> {
        stoppedPlanIds += planId
        if (stopResult is ApiResult.Success) {
            planFlow = flowOf(Loadable.Error(LoadErrorKind.API, ErrorCode.NOT_FOUND, "No plan"))
        }
        return stopResult
    }

    override suspend fun getJob(jobId: String): ApiResult<Job> {
        polledJobIds += jobId
        return jobHandler(jobId)
    }

    override suspend fun pendingTrainingPlanProposals(): ApiResult<List<Proposal>> = proposalResult

    override suspend fun acceptProposal(proposalId: String): ApiResult<Proposal> {
        acceptedProposalIds += proposalId
        return acceptResult
    }

    override suspend fun rejectProposal(proposalId: String): ApiResult<Proposal> {
        rejectedProposalIds += proposalId
        return rejectResult
    }

    fun setAllLoading() {
        goalsFlow = flowOf(Loadable.Loading)
        planFlow = flowOf(Loadable.Loading)
        workoutsFlow = flowOf(Loadable.Loading)
        insightsFlow = flowOf(Loadable.Loading)
        proposalsFlow = flowOf(Loadable.Loading)
    }

    fun setAllOffline() {
        goalsFlow = flowOf(Loadable.Loading, Loadable.Error(LoadErrorKind.OFFLINE))
        planFlow = flowOf(Loadable.Loading, Loadable.Error(LoadErrorKind.OFFLINE))
        workoutsFlow = flowOf(Loadable.Loading, Loadable.Error(LoadErrorKind.OFFLINE))
        insightsFlow = flowOf(Loadable.Loading, Loadable.Error(LoadErrorKind.OFFLINE))
        proposalsFlow = flowOf(Loadable.Loading, Loadable.Error(LoadErrorKind.OFFLINE))
    }

    fun setAllApiError() {
        val error = Loadable.Error(LoadErrorKind.API, ErrorCode.INTERNAL_ERROR, "Server error")
        goalsFlow = flowOf(Loadable.Loading, error)
        planFlow = flowOf(Loadable.Loading, error)
        workoutsFlow = flowOf(Loadable.Loading, error)
        insightsFlow = flowOf(Loadable.Loading, error)
        proposalsFlow = flowOf(Loadable.Loading, error)
    }

    fun setAllEmpty() {
        goalsFlow = flowOf(content(GoalCurrentResponse(null)))
        planFlow = flowOf(Loadable.Loading, Loadable.Error(LoadErrorKind.OFFLINE))
        workoutsFlow = flowOf(content(WorkoutListResponse(emptyList(), null)))
        insightsFlow = flowOf(
            content(
                TrainingInsightsResponse(
                    generatedAt = "2026-12-21T07:00:00Z",
                    averageWeeklyLoad = 0.0,
                    weeks = emptyList()
                )
            )
        )
        proposalsFlow = flowOf(content(ProposalListResponse(emptyList(), null)))
        fitnessFlow = flowOf(Loadable.Empty)
        dailyFlow = flowOf(Loadable.Empty)
    }
}

class TrainViewModelTest {
    @get:Rule
    val mainDispatcherRule = MainDispatcherRule()

    private val today = LocalDate.of(2026, 12, 21)

    @Test
    fun markingDoneUpdatesTheSessionAndSaysSo() {
        val data = FakeTrainDataSource()
        val viewModel = viewModel(data)
        viewModel.markDone(SampleData.plannedToday.id)
        val content = (viewModel.uiState.value as TrainUiState.Content).data
        assertEquals(PlannedWorkoutStatus.DONE, content.selectedDayWorkouts.single().status)
        assertEquals("Workout marked done.", content.notice)
        assertNull(content.submittingWorkoutId)
        assertEquals(SampleData.plan.id, data.updates.single().params.id)
    }

    @Test
    fun skippingOfflineKeepsTheChoiceUntilItSyncs() {
        val data = FakeTrainDataSource().apply { updateResult = ApiResult.Offline }
        val viewModel = viewModel(data)
        viewModel.skipWorkout(SampleData.plannedToday.id)
        val content = (viewModel.uiState.value as TrainUiState.Content).data
        assertEquals(PlannedWorkoutStatus.SKIPPED, content.selectedDayWorkouts.single().status)
        assertEquals("Saved offline. It will sync when you're back online.", content.notice)
    }

    @Test
    fun movingShowsTheSessionOnItsNewDayAndOffersUndo() {
        val data = FakeTrainDataSource()
        val viewModel = viewModel(data)
        viewModel.openMove(SampleData.plannedToday.id)
        val choose = viewModel.moveFlow.value as MoveUi.Choose
        assertEquals(listOf(today.plusDays(3), today.plusDays(7)), choose.dates)

        viewModel.moveTo(today.plusDays(3))
        val content = (viewModel.uiState.value as TrainUiState.Content).data
        assertEquals(MoveUi.Closed, viewModel.moveFlow.value)
        assertEquals(today.plusDays(3), content.selectedDate)
        assertEquals(SampleData.plannedToday.id, content.selectedDayWorkouts.single().id)
        assertEquals(MovedUi(SampleData.plannedToday.id, today, today.plusDays(3)), content.moved)

        viewModel.undoMove()
        val undone = (viewModel.uiState.value as TrainUiState.Content).data
        assertEquals(listOf("2026-12-24", "2026-12-21"), data.moves)
        assertEquals(today, undone.selectedDate)
        assertNull(undone.moved)
    }

    @Test
    fun movingOfflineSaysSoAndLeavesTheSession() {
        val data = FakeTrainDataSource().apply { moveResult = { ApiResult.Offline } }
        val viewModel = viewModel(data)
        viewModel.openMove(SampleData.plannedToday.id)
        viewModel.moveTo(today.plusDays(3))
        val choose = viewModel.moveFlow.value as MoveUi.Choose
        assertEquals(
            "Couldn't move it: no connection to Fuelstride. It's still on Monday 21/12/2026.",
            choose.error
        )
        val content = (viewModel.uiState.value as TrainUiState.Content).data
        assertEquals(SampleData.plannedToday.id, content.selectedDayWorkouts.single().id)
        assertNull(content.moved)
    }

    @Test
    fun aRefusedMoveOrUndoSaysWhy() {
        val data = FakeTrainDataSource()
        val viewModel = viewModel(data)
        viewModel.openMove(SampleData.plannedToday.id)
        viewModel.moveTo(today.plusDays(3))
        data.moveResult = { ApiResult.Error(ErrorCode.CONFLICT, "This session cannot move to that day.") }
        viewModel.undoMove()
        val content = (viewModel.uiState.value as TrainUiState.Content).data
        assertEquals(today.plusDays(3), content.moved?.to)
        assertTrue(content.notice.orEmpty().startsWith("Couldn't undo: "))
    }

    @Test
    fun stoppingThePlanLeavesNoPlan() {
        val data = FakeTrainDataSource()
        val viewModel = viewModel(data)
        viewModel.stopPlan()
        val content = (viewModel.uiState.value as TrainUiState.Content).data
        assertEquals(listOf(SampleData.plan.id), data.stoppedPlanIds)
        assertNull(content.plan)
        assertNull(content.notice)
    }

    @Test
    fun stoppingOfflineSaysSoAndKeepsThePlan() {
        val data = FakeTrainDataSource().apply { stopResult = ApiResult.Offline }
        val viewModel = viewModel(data)
        viewModel.stopPlan()
        val content = (viewModel.uiState.value as TrainUiState.Content).data
        assertEquals(SampleData.plan.id, content.plan?.id)
        assertEquals("Couldn't stop the plan: no connection to Fuelstride. Your plan is unchanged.", content.notice)
    }

    @Test
    fun aRefusedStopKeepsThePlan() {
        val data = FakeTrainDataSource().apply {
            stopResult = ApiResult.Error(ErrorCode.INTERNAL_ERROR, "Server error")
        }
        val viewModel = viewModel(data)
        viewModel.stopPlan()
        val content = (viewModel.uiState.value as TrainUiState.Content).data
        assertEquals(SampleData.plan.id, content.plan?.id)
        assertTrue(content.notice.orEmpty().endsWith("Your plan is unchanged."))
    }

    private fun viewModel(data: FakeTrainDataSource): TrainViewModel = TrainViewModel(
        data = data,
        today = { today },
        pollIntervalMillis = 0L
    )

    @Test
    fun loadingState() {
        val data = FakeTrainDataSource().apply { setAllLoading() }
        assertEquals(TrainUiState.Loading, viewModel(data).uiState.value)
    }

    @Test
    fun offlineWithoutCacheIsOfflineError() {
        val data = FakeTrainDataSource().apply { setAllOffline() }
        val state = viewModel(data).uiState.value as TrainUiState.Error
        assertEquals(LoadErrorKind.OFFLINE, state.kind)
    }

    @Test
    fun apiErrorCarriesMessage() {
        val data = FakeTrainDataSource().apply { setAllApiError() }
        val state = viewModel(data).uiState.value as TrainUiState.Error
        assertEquals(LoadErrorKind.API, state.kind)
        assertEquals("Server error", state.message)
    }

    @Test
    fun noPlanOrHistoryIsEmpty() {
        val data = FakeTrainDataSource().apply { setAllEmpty() }
        assertEquals(TrainUiState.Empty, viewModel(data).uiState.value)
    }

    @Test
    fun weightAndSleepAloneAreNotAnEmptyScreen() {
        val data = FakeTrainDataSource().apply {
            setAllEmpty()
            dailyFlow = flowOf(content(SampleData.trendDays))
        }
        assertTrue(viewModel(data).uiState.value is TrainUiState.Content)
    }

    @Test
    fun trendsAskForSixWeeksAndAYearAndNeverHoldTheScreenBack() {
        val data = FakeTrainDataSource().apply { dailyFlow = flowOf(Loadable.Loading) }
        val state = viewModel(data).uiState.value as TrainUiState.Content
        assertEquals(Loadable.Loading, state.data.daily)
        assertEquals(listOf("2026-11-10" to "2026-12-21", "2025-12-22" to "2026-12-21"), data.trendRanges)
    }

    @Test
    fun contentBuildsWeekPlanTrendsHistoryAndProposal() {
        val data = FakeTrainDataSource()
        val vm = viewModel(data)
        val content = (vm.uiState.value as TrainUiState.Content).data
        assertEquals(today, content.today)
        assertEquals(LocalDate.of(2026, 12, 21), content.weekStart)
        assertEquals(today, content.selectedDate)
        assertEquals(7, content.weekDays.size)
        assertEquals("Mon", content.weekDays.first().dayLabel)
        assertEquals("21", content.weekDays.first().dateLabel)
        assertTrue(content.weekDays.first().isSelected)
        assertTrue(content.weekDays[1].hasWorkout)
        assertEquals(listOf(SampleData.plannedToday.id), content.selectedDayWorkouts.map { it.id })
        assertEquals(2, content.weekWorkouts.size)
        assertEquals(1, content.planWeek?.index)
        assertEquals(listOf(SampleData.workout.id), content.workouts.map { it.id })
        assertEquals(310.0, content.insights?.averageWeeklyLoad ?: 0.0, 0.0)
        assertEquals(8, content.weeklyVolume.size)
        assertEquals(52, content.weeklyVolume.last().minutes)
        assertEquals(SampleData.proposal.id, content.pendingProposal?.id)
        assertFalse(vm.uiState.value.let { it is TrainUiState.Content && it.isStale })
    }

    @Test
    fun staleContentIsMarked() {
        val data = FakeTrainDataSource()
        data.planFlow = flowOf(content(SampleData.plan, isStale = true))
        val state = viewModel(data).uiState.value as TrainUiState.Content
        assertTrue(state.isStale)
    }

    @Test
    fun selectingDayAndMovingWeeksUpdatesSelection() {
        val data = FakeTrainDataSource()
        val vm = viewModel(data)
        vm.selectDay(LocalDate.of(2026, 12, 22))
        val selected = (vm.uiState.value as TrainUiState.Content).data
        assertEquals(LocalDate.of(2026, 12, 22), selected.selectedDate)
        assertEquals(listOf(SampleData.plannedIntervals.id), selected.selectedDayWorkouts.map { it.id })
        assertTrue(selected.weekDays[1].isSelected)
        vm.nextWeek()
        val next = (vm.uiState.value as TrainUiState.Content).data
        assertEquals(LocalDate.of(2026, 12, 28), next.weekStart)
        assertEquals(LocalDate.of(2026, 12, 28), next.selectedDate)
        assertEquals(2, next.planWeek?.index)
        vm.previousWeek()
        val back = (vm.uiState.value as TrainUiState.Content).data
        assertEquals(today, back.weekStart)
        assertEquals(today, back.selectedDate)
    }

    @Test
    fun workoutHistoryIsSortedNewestFirst() {
        val data = FakeTrainDataSource()
        val older = SampleData.workout.copy(
            id = "older",
            startTime = "2026-12-15T18:00:00Z",
            endTime = "2026-12-15T18:30:00Z"
        )
        data.workoutsFlow = flowOf(content(WorkoutListResponse(listOf(older, SampleData.workout), null)))
        val vm = viewModel(data)
        val content = (vm.uiState.value as TrainUiState.Content).data
        assertEquals(listOf(SampleData.workout.id, "older"), content.workouts.map { it.id })
    }

    @Test
    fun startGenerateWithNoGoalShowsNoGoal() {
        val data = FakeTrainDataSource()
        data.goalsFlow = flowOf(content(GoalCurrentResponse(null)))
        val vm = viewModel(data)
        vm.startGenerate()
        assertEquals(PlanFlowUi.NoGoal, vm.planFlow.value)
    }

    @Test
    fun goalSummaryThenProgressThenReviewOnSuccess() {
        val data = FakeTrainDataSource()
        data.jobHandler = { id -> ApiResult.Success(sampleJob(id, JobStatus.SUCCEEDED)) }
        val vm = viewModel(data)
        vm.startGenerate()
        val summary = vm.planFlow.value as PlanFlowUi.GoalSummary
        assertEquals(SampleData.goal, summary.goal)
        assertTrue(summary.hasActivePlan)
        vm.confirmGenerate()
        val review = vm.planFlow.value as PlanFlowUi.Review
        assertEquals(SampleData.proposal.id, review.proposal.id)
        assertEquals(SampleData.plan.id, review.plan?.id)
        assertEquals(listOf(SampleData.goal.id), data.generatedGoalIds)
        assertEquals(listOf("job1"), data.polledJobIds)
    }

    @Test
    fun progressShowsWhileJobRunsAndBackCancelsPolling() {
        val data = FakeTrainDataSource()
        val gate = CompletableDeferred<ApiResult<Job>>()
        data.jobHandler = { gate.await() }
        val vm = viewModel(data)
        vm.startGenerate()
        vm.confirmGenerate()
        val progress = vm.planFlow.value as PlanFlowUi.Progress
        assertEquals("job1", progress.jobId)
        assertEquals(JobStatus.QUEUED, progress.status)
        vm.backFromFlow()
        assertEquals(PlanFlowUi.Idle, vm.planFlow.value)
        gate.complete(ApiResult.Success(sampleJob("job1", JobStatus.SUCCEEDED)))
        assertEquals(PlanFlowUi.Idle, vm.planFlow.value)
    }

    @Test
    fun queuedThenRunningJobReachesReview() {
        val data = FakeTrainDataSource()
        val results = ArrayDeque(
            listOf(
                ApiResult.Success(sampleJob("job1", JobStatus.QUEUED)),
                ApiResult.Success(sampleJob("job1", JobStatus.RUNNING)),
                ApiResult.Success(sampleJob("job1", JobStatus.SUCCEEDED))
            )
        )
        data.jobHandler = { results.removeFirst() }
        val vm = viewModel(data)
        vm.startGenerate()
        vm.confirmGenerate()
        assertTrue(vm.planFlow.value is PlanFlowUi.Review)
        assertEquals(3, data.polledJobIds.size)
    }

    @Test
    fun failedJobShowsFailureAndRetryReturnsToGoal() {
        val data = FakeTrainDataSource()
        data.jobHandler = { id ->
            ApiResult.Success(sampleJob(id, JobStatus.FAILED, ApiError(ErrorCode.INTERNAL_ERROR, "Model refused")))
        }
        val vm = viewModel(data)
        vm.startGenerate()
        vm.confirmGenerate()
        val failed = vm.planFlow.value as PlanFlowUi.Failed
        assertEquals("Model refused", failed.message)
        assertFalse(failed.offline)
        vm.retryGenerate()
        assertTrue(vm.planFlow.value is PlanFlowUi.GoalSummary)
    }

    @Test
    fun generateConsentErrorExplainsHowToTurnOnAi() {
        val data = FakeTrainDataSource()
        data.generateResult = ApiResult.Error(ErrorCode.CONSENT_REQUIRED, "Consent required")
        val vm = viewModel(data)
        vm.startGenerate()
        vm.confirmGenerate()
        val failed = vm.planFlow.value as PlanFlowUi.Failed
        assertEquals("Turn on AI processing in Settings to generate a plan.", failed.message)
    }

    @Test
    fun generateFeatureUnavailableMarksTheStateAsNeedingAi() {
        val data = FakeTrainDataSource()
        data.generateResult = ApiResult.Error(ErrorCode.FEATURE_UNAVAILABLE, "Not configured")
        val vm = viewModel(data)
        vm.startGenerate()
        vm.confirmGenerate()
        val failed = vm.planFlow.value as PlanFlowUi.Failed
        assertEquals("Plan generation isn't available right now.", failed.message)
        assertTrue(failed.aiUnavailable)
    }

    @Test
    fun failedJobFeatureUnavailableMarksTheStateAsNeedingAi() {
        val data = FakeTrainDataSource()
        data.jobHandler = { id ->
            ApiResult.Success(
                sampleJob(id, JobStatus.FAILED, ApiError(ErrorCode.FEATURE_UNAVAILABLE, "Not configured"))
            )
        }
        val vm = viewModel(data)
        vm.startGenerate()
        vm.confirmGenerate()
        val failed = vm.planFlow.value as PlanFlowUi.Failed
        assertTrue(failed.aiUnavailable)
    }

    @Test
    fun generateOfflineShowsOfflineFailure() {
        val data = FakeTrainDataSource()
        data.generateResult = ApiResult.Offline
        val vm = viewModel(data)
        vm.startGenerate()
        vm.confirmGenerate()
        val failed = vm.planFlow.value as PlanFlowUi.Failed
        assertTrue(failed.offline)
        assertEquals(OFFLINE_MESSAGE, failed.message)
    }

    @Test
    fun pollingOfflineShowsOfflineFailure() {
        val data = FakeTrainDataSource()
        data.jobHandler = { ApiResult.Offline }
        val vm = viewModel(data)
        vm.startGenerate()
        vm.confirmGenerate()
        val failed = vm.planFlow.value as PlanFlowUi.Failed
        assertTrue(failed.offline)
    }

    @Test
    fun finishedJobWithoutProposalFails() {
        val data = FakeTrainDataSource()
        data.proposalResult = ApiResult.Success(emptyList())
        val vm = viewModel(data)
        vm.startGenerate()
        vm.confirmGenerate()
        val failed = vm.planFlow.value as PlanFlowUi.Failed
        assertEquals("The plan finished but no proposal was waiting.", failed.message)
    }

    @Test
    fun unreadableProposalFails() {
        val data = FakeTrainDataSource()
        data.proposalResult = ApiResult.Success(
            listOf(SampleData.proposal.copy(payload = JsonPrimitive("bad")))
        )
        val vm = viewModel(data)
        vm.startGenerate()
        vm.confirmGenerate()
        val failed = vm.planFlow.value as PlanFlowUi.Failed
        assertEquals("The plan proposal could not be read.", failed.message)
    }

    @Test
    fun newestProposalIsReviewedEvenWhenAnOlderPendingProposalComesFirst() {
        val data = FakeTrainDataSource()
        val olderPlan = SampleData.plan.copy(
            id = "older-plan",
            generatedBy = GeneratedBy(
                model = "claude-opus-5-5",
                at = "2026-12-19T09:00:00Z"
            )
        )
        val newerPlan = SampleData.plan.copy(
            id = "newer-plan",
            generatedBy = GeneratedBy(
                model = "claude-opus-5-5",
                at = "2026-12-21T09:00:00Z"
            )
        )
        val older = SampleData.proposal.copy(
            id = "01936c8e-1c2a-7000-8000-000000000010",
            payload = FuelstrideJson.encodeToJsonElement(TrainingPlan.serializer(), olderPlan)
        )
        val newer = SampleData.proposal.copy(
            id = "01936c8e-1c2a-7000-8000-000000000020",
            payload = FuelstrideJson.encodeToJsonElement(TrainingPlan.serializer(), newerPlan)
        )
        data.proposalResult = ApiResult.Success(listOf(older, newer))
        val vm = viewModel(data)
        vm.startGenerate()
        vm.confirmGenerate()
        val review = vm.planFlow.value as PlanFlowUi.Review
        assertEquals(newer.id, review.proposal.id)
        assertEquals("newer-plan", review.plan?.id)
    }

    @Test
    fun newestReadableProposalSkipsUnreadableOnes() {
        val data = FakeTrainDataSource()
        val unreadable = SampleData.proposal.copy(
            id = "unreadable",
            payload = JsonPrimitive("bad")
        )
        data.proposalResult = ApiResult.Success(listOf(unreadable, SampleData.proposal))
        val vm = viewModel(data)
        vm.startGenerate()
        vm.confirmGenerate()
        val review = vm.planFlow.value as PlanFlowUi.Review
        assertEquals(SampleData.proposal.id, review.proposal.id)
    }

    @Test
    fun openPendingProposalShowsReview() {
        val data = FakeTrainDataSource()
        val vm = viewModel(data)
        vm.openProposal(SampleData.proposal.id)
        val review = vm.planFlow.value as PlanFlowUi.Review
        assertEquals(SampleData.proposal.id, review.proposal.id)
        assertEquals(SampleData.plan.id, review.plan?.id)
        assertFalse(review.isSubmitting)
    }

    @Test
    fun openUnknownProposalSetsNotice() {
        val data = FakeTrainDataSource()
        val vm = viewModel(data)
        vm.openProposal("missing")
        assertEquals(PlanFlowUi.Idle, vm.planFlow.value)
        assertEquals("That proposal is no longer waiting.", (vm.uiState.value as TrainUiState.Content).data.notice)
    }

    @Test
    fun acceptProposalReturnsToTrainWithNoticeAndRefreshes() {
        val data = FakeTrainDataSource()
        val vm = viewModel(data)
        vm.openProposal(SampleData.proposal.id)
        val callsBefore = data.planCalls
        vm.acceptProposal()
        assertEquals(listOf(SampleData.proposal.id), data.acceptedProposalIds)
        assertEquals(PlanFlowUi.Idle, vm.planFlow.value)
        vm.dismissNotice()
        assertTrue(data.planCalls > callsBefore)
        assertTrue(vm.uiState.value is TrainUiState.Content)
    }

    @Test
    fun rejectProposalShowsRejectedNotice() {
        val data = FakeTrainDataSource()
        val vm = viewModel(data)
        vm.openProposal(SampleData.proposal.id)
        vm.rejectProposal()
        assertEquals(listOf(SampleData.proposal.id), data.rejectedProposalIds)
        assertEquals(PlanFlowUi.Idle, vm.planFlow.value)
        val content = vm.uiState.value as TrainUiState.Content
        assertEquals("Plan rejected. Your current plan is unchanged.", content.data.notice)
    }

    @Test
    fun offlineAcceptSavesOptimistically() {
        val data = FakeTrainDataSource()
        data.acceptResult = ApiResult.Offline
        val vm = viewModel(data)
        vm.openProposal(SampleData.proposal.id)
        vm.acceptProposal()
        assertEquals(PlanFlowUi.Idle, vm.planFlow.value)
        val content = vm.uiState.value as TrainUiState.Content
        assertEquals(
            "Plan acceptance saved offline. It will sync when you're back online.",
            content.data.notice
        )
    }

    @Test
    fun failedAcceptStaysOnReviewWithMessage() {
        val data = FakeTrainDataSource()
        data.acceptResult = ApiResult.Error(ErrorCode.FEATURE_UNAVAILABLE, "Not configured")
        val vm = viewModel(data)
        vm.openProposal(SampleData.proposal.id)
        vm.acceptProposal()
        val review = vm.planFlow.value as PlanFlowUi.Review
        assertFalse(review.isSubmitting)
        assertEquals("Plan generation isn't available right now.", review.errorMessage)
    }

    @Test
    fun decodeProposalPlanRejectsMalformedPayload() {
        val bad = SampleData.proposal.copy(payload = JsonPrimitive("not a plan"))
        assertNull(decodeProposalPlan(bad))
        assertEquals(SampleData.plan, decodeProposalPlan(SampleData.proposal))
    }

    @Test
    fun weeklyVolumeGroupsByLocalWeekAndIgnoresEmptyHistory() {
        assertEquals(
            emptyList<WeeklyVolumePoint>(),
            weeklyVolume(emptyList(), today, java.time.ZoneId.of("Pacific/Auckland"))
        )
        val points = weeklyVolume(listOf(SampleData.workout), today, java.time.ZoneId.of("Pacific/Auckland"))
        assertEquals(8, points.size)
        assertEquals(52, points.last().minutes)
        val old = weeklyVolume(
            listOf(SampleData.workout.copy(startTime = "2026-01-01T00:00:00Z")),
            today,
            java.time.ZoneId.of("Pacific/Auckland")
        )
        assertEquals(emptyList<WeeklyVolumePoint>(), old)
    }
}
