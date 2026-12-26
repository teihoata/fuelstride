package nz.fuelstride.app.feature.train

import kotlinx.coroutines.flow.Flow
import nz.fuelstride.app.AppContainer
import nz.fuelstride.core.model.DailyResponse
import nz.fuelstride.core.model.FitnessTrendResponse
import nz.fuelstride.core.model.GeneratePlanBody
import nz.fuelstride.core.model.GenerateTrainingPlanRequest
import nz.fuelstride.core.model.GetJobRequest
import nz.fuelstride.core.model.GoalCurrentResponse
import nz.fuelstride.core.model.IdParams
import nz.fuelstride.core.model.Job
import nz.fuelstride.core.model.JobAcceptedResponse
import nz.fuelstride.core.model.ListProposalsRequest
import nz.fuelstride.core.model.ListWorkoutsRequest
import nz.fuelstride.core.model.OkResponse
import nz.fuelstride.core.model.PlannedWorkout
import nz.fuelstride.core.model.PlannedWorkoutMoveOptionsResponse
import nz.fuelstride.core.model.Proposal
import nz.fuelstride.core.model.ProposalKind
import nz.fuelstride.core.model.ProposalListQuery
import nz.fuelstride.core.model.ProposalListResponse
import nz.fuelstride.core.model.ProposalStatus
import nz.fuelstride.core.model.TrainingInsightsResponse
import nz.fuelstride.core.model.TrainingPlan
import nz.fuelstride.core.model.UpdatePlannedWorkoutRequest
import nz.fuelstride.core.model.WorkoutListQuery
import nz.fuelstride.core.model.WorkoutListResponse
import nz.fuelstride.core.network.ApiResult
import nz.fuelstride.core.repository.Loadable

/** Everything the Train screen reads and writes. */
@Suppress("TooManyFunctions")
interface TrainDataSource {
    fun currentGoal(): Flow<Loadable<GoalCurrentResponse>>
    fun activePlan(): Flow<Loadable<TrainingPlan>>
    fun workouts(): Flow<Loadable<WorkoutListResponse>>
    fun insights(): Flow<Loadable<TrainingInsightsResponse>>
    fun pendingProposals(): Flow<Loadable<ProposalListResponse>>
    fun fitnessTrend(from: String, to: String): Flow<Loadable<FitnessTrendResponse>>
    fun daily(from: String, to: String): Flow<Loadable<DailyResponse>>
    suspend fun updatePlannedWorkout(request: UpdatePlannedWorkoutRequest): ApiResult<PlannedWorkout>
    suspend fun moveOptions(planId: String, workoutId: String): ApiResult<PlannedWorkoutMoveOptionsResponse>
    suspend fun movePlannedWorkout(planId: String, workoutId: String, date: String): ApiResult<PlannedWorkout>
    suspend fun generatePlan(goalId: String): ApiResult<JobAcceptedResponse>
    suspend fun stopPlan(planId: String): ApiResult<OkResponse>
    suspend fun getJob(jobId: String): ApiResult<Job>
    suspend fun pendingTrainingPlanProposals(): ApiResult<List<Proposal>>
    suspend fun acceptProposal(proposalId: String): ApiResult<Proposal>
    suspend fun rejectProposal(proposalId: String): ApiResult<Proposal>
}

/** [TrainDataSource] backed by the core repositories and API client. */
@Suppress("TooManyFunctions")
internal class CoreTrainDataSource(container: AppContainer, private val clock: () -> Long = System::currentTimeMillis) :
    TrainDataSource {
    private val account = container.accountRepository
    private val training = container.trainingRepository
    private val coach = container.coachRepository
    private val api = container.apiClient
    private val cache = container.responseCache

    override fun currentGoal(): Flow<Loadable<GoalCurrentResponse>> = account.currentGoal()

    override fun activePlan(): Flow<Loadable<TrainingPlan>> = training.activePlan()

    override fun workouts(): Flow<Loadable<WorkoutListResponse>> = cachedReadFlow(
        cache = cache,
        cacheKey = WORKOUTS_CACHE_KEY,
        area = TRAINING_CACHE_AREA,
        serializer = WorkoutListResponse.serializer(),
        clock = clock,
        fetch = { api.listWorkouts(ListWorkoutsRequest(WorkoutListQuery(limit = WORKOUT_PAGE_SIZE))) }
    )

    override fun insights(): Flow<Loadable<TrainingInsightsResponse>> = training.insights()

    override fun fitnessTrend(from: String, to: String): Flow<Loadable<FitnessTrendResponse>> =
        training.fitnessTrend(from, to)

    override fun daily(from: String, to: String): Flow<Loadable<DailyResponse>> = training.daily(from, to)

    override fun pendingProposals(): Flow<Loadable<ProposalListResponse>> = coach.proposals(
        ProposalListQuery(
            kind = ProposalKind.TRAINING_PLAN,
            status = ProposalStatus.PENDING,
            limit = PROPOSAL_PAGE_SIZE
        )
    )

    override suspend fun updatePlannedWorkout(request: UpdatePlannedWorkoutRequest): ApiResult<PlannedWorkout> =
        training.updatePlannedWorkout(request)

    override suspend fun moveOptions(planId: String, workoutId: String) = training.moveOptions(planId, workoutId)

    override suspend fun movePlannedWorkout(planId: String, workoutId: String, date: String) =
        training.movePlannedWorkout(planId, workoutId, date)

    override suspend fun generatePlan(goalId: String): ApiResult<JobAcceptedResponse> =
        api.generateTrainingPlan(GenerateTrainingPlanRequest(GeneratePlanBody(goalId)))

    override suspend fun stopPlan(planId: String): ApiResult<OkResponse> = training.stopPlan(planId)

    override suspend fun getJob(jobId: String): ApiResult<Job> = api.getJob(GetJobRequest(IdParams(jobId)))

    override suspend fun pendingTrainingPlanProposals(): ApiResult<List<Proposal>> {
        val result = api.listProposals(
            ListProposalsRequest(
                ProposalListQuery(
                    kind = ProposalKind.TRAINING_PLAN,
                    status = ProposalStatus.PENDING,
                    limit = PROPOSAL_PAGE_SIZE
                )
            )
        )
        return when (result) {
            is ApiResult.Success -> ApiResult.Success(
                result.data.items.filter {
                    it.kind == ProposalKind.TRAINING_PLAN && it.status == ProposalStatus.PENDING
                }
            )

            is ApiResult.Error -> result

            is ApiResult.Offline -> result
        }
    }

    override suspend fun acceptProposal(proposalId: String): ApiResult<Proposal> = coach.acceptProposal(proposalId)

    override suspend fun rejectProposal(proposalId: String): ApiResult<Proposal> = coach.rejectProposal(proposalId)

    private companion object {
        private const val PROPOSAL_PAGE_SIZE: Int = 20
        private const val WORKOUT_PAGE_SIZE: Int = 50
        private const val TRAINING_CACHE_AREA: String = "training"
    }
}
