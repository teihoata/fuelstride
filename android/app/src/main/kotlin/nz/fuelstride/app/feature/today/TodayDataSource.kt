package nz.fuelstride.app.feature.today

import kotlinx.coroutines.flow.Flow
import nz.fuelstride.app.AppContainer
import nz.fuelstride.core.model.ConnectionListResponse
import nz.fuelstride.core.model.DailyResponse
import nz.fuelstride.core.model.ListProposalsRequest
import nz.fuelstride.core.model.MeResponse
import nz.fuelstride.core.model.MealPlan
import nz.fuelstride.core.model.NutritionTargetsResponse
import nz.fuelstride.core.model.PlannedWorkout
import nz.fuelstride.core.model.ProposalListQuery
import nz.fuelstride.core.model.ProposalListResponse
import nz.fuelstride.core.model.ProposalStatus
import nz.fuelstride.core.model.RecipeListQuery
import nz.fuelstride.core.model.RecipeListResponse
import nz.fuelstride.core.model.TrainingPlan
import nz.fuelstride.core.model.UpdatePlannedWorkoutRequest
import nz.fuelstride.core.model.WorkoutListResponse
import nz.fuelstride.core.network.ApiResult
import nz.fuelstride.core.repository.Loadable

/** Everything the Today screen reads and writes. */
internal interface TodayDataSource {
    fun me(): Flow<Loadable<MeResponse>>
    fun daily(date: String): Flow<Loadable<DailyResponse>>
    fun activePlan(): Flow<Loadable<TrainingPlan>>
    fun workouts(): Flow<Loadable<WorkoutListResponse>>
    fun targets(date: String): Flow<Loadable<NutritionTargetsResponse>>
    fun currentMealPlan(): Flow<Loadable<MealPlan>>
    fun recipes(): Flow<Loadable<RecipeListResponse>>
    fun proposals(): Flow<Loadable<ProposalListResponse>>
    fun connections(): Flow<Loadable<ConnectionListResponse>>
    suspend fun updatePlannedWorkout(request: UpdatePlannedWorkoutRequest): ApiResult<PlannedWorkout>
}

/** [TodayDataSource] backed by the core repositories and API client. */
internal class CoreTodayDataSource(container: AppContainer) : TodayDataSource {
    private val account = container.accountRepository
    private val training = container.trainingRepository
    private val nutrition = container.nutritionRepository
    private val coach = container.coachRepository
    private val connections = container.connectionsRepository
    private val api = container.apiClient
    private val cache = container.responseCache

    override fun me(): Flow<Loadable<MeResponse>> = account.me()

    override fun daily(date: String): Flow<Loadable<DailyResponse>> = training.daily(date, date)

    override fun activePlan(): Flow<Loadable<TrainingPlan>> = training.activePlan()

    override fun workouts(): Flow<Loadable<WorkoutListResponse>> =
        nz.fuelstride.app.feature.train.workoutsFlow(api, cache, System::currentTimeMillis)

    override fun targets(date: String): Flow<Loadable<NutritionTargetsResponse>> = nutrition.targets(date, date)

    override fun currentMealPlan(): Flow<Loadable<MealPlan>> = nutrition.currentMealPlan()

    override fun recipes(): Flow<Loadable<RecipeListResponse>> =
        nutrition.recipes(RecipeListQuery(limit = RECIPE_PAGE_SIZE))

    override fun proposals(): Flow<Loadable<ProposalListResponse>> = coach.proposals(
        ProposalListQuery(status = ProposalStatus.PENDING, limit = PROPOSAL_PAGE_SIZE)
    )

    override fun connections(): Flow<Loadable<ConnectionListResponse>> = connections.connections()

    override suspend fun updatePlannedWorkout(request: UpdatePlannedWorkoutRequest): ApiResult<PlannedWorkout> =
        training.updatePlannedWorkout(request)

    private companion object {
        private const val RECIPE_PAGE_SIZE: Int = 100
        private const val PROPOSAL_PAGE_SIZE: Int = 20
    }
}
