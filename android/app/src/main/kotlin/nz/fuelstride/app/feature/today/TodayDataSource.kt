package nz.fuelstride.app.feature.today

import java.time.Instant
import java.time.LocalDate
import kotlinx.coroutines.ExperimentalCoroutinesApi
import kotlinx.coroutines.flow.Flow
import kotlinx.coroutines.flow.combine
import kotlinx.coroutines.flow.distinctUntilChanged
import kotlinx.coroutines.flow.emptyFlow
import kotlinx.coroutines.flow.flatMapLatest
import kotlinx.coroutines.flow.flowOf
import kotlinx.coroutines.flow.map
import kotlinx.coroutines.flow.onStart
import nz.fuelstride.app.AppContainer
import nz.fuelstride.app.feature.shop.mergeListWithOutbox
import nz.fuelstride.core.model.ConnectionListResponse
import nz.fuelstride.core.model.DailyResponse
import nz.fuelstride.core.model.GroceryList
import nz.fuelstride.core.model.GroceryListEstimateResponse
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
import nz.fuelstride.core.model.RefuelGuidance
import nz.fuelstride.core.model.TrainingPlan
import nz.fuelstride.core.model.UpdatePlannedWorkoutRequest
import nz.fuelstride.core.model.WeeklyReview
import nz.fuelstride.core.model.WorkoutListResponse
import nz.fuelstride.core.network.ApiResult
import nz.fuelstride.core.repository.Loadable

/** The current grocery list and its price estimate, when there is one. */
data class ShopSnapshot(val list: GroceryList, val estimate: GroceryListEstimateResponse?)

/** Everything the Today screen reads and writes. */
@Suppress("TooManyFunctions")
interface TodayDataSource {
    fun me(): Flow<Loadable<MeResponse>>

    /** Emits after the training plan is stopped. */
    fun planChanges(): Flow<Unit> = emptyFlow()

    /** Emits when a health sync has put new workouts on the server. */
    fun healthUploads(): Flow<Unit> = emptyFlow()
    fun daily(date: String): Flow<Loadable<DailyResponse>>
    fun activePlan(): Flow<Loadable<TrainingPlan>>
    fun workouts(): Flow<Loadable<WorkoutListResponse>>
    fun targets(date: String): Flow<Loadable<NutritionTargetsResponse>>
    fun currentMealPlan(): Flow<Loadable<MealPlan>>
    fun nextMealPlan(): Flow<Loadable<MealPlan>>

    /** What to eat and drink after the workout just finished. */
    fun refuel(): Flow<Loadable<RefuelGuidance>>

    /** When the person last said they had eaten after a workout, kept on this phone. */
    fun refuelEatenAt(): Instant?
    fun markRefuelEaten(at: Instant)

    /** The newest finished week in review. */
    fun weeklyReview(): Flow<Loadable<WeeklyReview>>

    /** The Monday of the newest review opened on this phone. */
    fun openedReviewWeek(): String?
    fun recipes(): Flow<Loadable<RecipeListResponse>>
    fun proposals(): Flow<Loadable<ProposalListResponse>>
    fun connections(): Flow<Loadable<ConnectionListResponse>>

    /** The current grocery list with offline ticks applied, or null when there is none. */
    fun shop(): Flow<ShopSnapshot?>
    suspend fun updatePlannedWorkout(request: UpdatePlannedWorkoutRequest): ApiResult<PlannedWorkout>
}

/** [TodayDataSource] backed by the core repositories and API client. */
@Suppress("TooManyFunctions")
internal class CoreTodayDataSource(container: AppContainer) : TodayDataSource {
    private val account = container.accountRepository
    private val training = container.trainingRepository
    private val nutrition = container.nutritionRepository
    private val coach = container.coachRepository
    private val connections = container.connectionsRepository
    private val api = container.apiClient
    private val cache = container.responseCache
    private val healthSync = container.healthSyncEngine
    private val reviews = container.reviewGateway
    private val refuelMarks = container.refuelMarks
    private val shopGateway = container.shopGateway

    override fun me(): Flow<Loadable<MeResponse>> = account.me()

    override fun planChanges(): Flow<Unit> = training.planChanges

    override fun healthUploads(): Flow<Unit> = healthSync.uploads

    // The days before today are the baseline the hero compares HRV with.
    override fun daily(date: String): Flow<Loadable<DailyResponse>> =
        training.daily(LocalDate.parse(date).minusDays(HRV_BASELINE_DAYS).toString(), date)

    override fun activePlan(): Flow<Loadable<TrainingPlan>> = training.activePlan()

    override fun workouts(): Flow<Loadable<WorkoutListResponse>> =
        nz.fuelstride.app.feature.train.workoutsFlow(api, cache, System::currentTimeMillis)

    override fun targets(date: String): Flow<Loadable<NutritionTargetsResponse>> = nutrition.targets(date, date)

    override fun currentMealPlan(): Flow<Loadable<MealPlan>> = nutrition.currentMealPlan()

    override fun nextMealPlan(): Flow<Loadable<MealPlan>> = nutrition.nextMealPlan()

    override fun refuel(): Flow<Loadable<RefuelGuidance>> = nutrition.refuel()

    override fun refuelEatenAt(): Instant? = refuelMarks.eatenAt()

    override fun markRefuelEaten(at: Instant) = refuelMarks.markEaten(at)

    override fun weeklyReview(): Flow<Loadable<WeeklyReview>> = reviews.review()

    override fun openedReviewWeek(): String? = reviews.openedWeek()

    override fun recipes(): Flow<Loadable<RecipeListResponse>> =
        nutrition.recipes(RecipeListQuery(limit = RECIPE_PAGE_SIZE))

    override fun proposals(): Flow<Loadable<ProposalListResponse>> = coach.proposals(
        ProposalListQuery(status = ProposalStatus.PENDING, limit = PROPOSAL_PAGE_SIZE)
    )

    override fun connections(): Flow<Loadable<ConnectionListResponse>> = connections.connections()

    @OptIn(ExperimentalCoroutinesApi::class)
    override fun shop(): Flow<ShopSnapshot?> = shopGateway.lists()
        .map { (it as? Loadable.Content)?.data?.items?.firstOrNull() }
        .distinctUntilChanged()
        .flatMapLatest { list ->
            if (list == null) {
                flowOf(null)
            } else {
                combine(
                    shopGateway.list(list.id).map { (it as? Loadable.Content)?.data ?: list }.onStart { emit(list) },
                    shopGateway.estimate(list.id)
                        .map { (it as? Loadable.Content)?.data }
                        .onStart { emit(null) },
                    shopGateway.outbox().onStart { emit(emptyList()) }
                ) { latest, estimate, pending -> ShopSnapshot(mergeListWithOutbox(latest, pending), estimate) }
            }
        }

    override suspend fun updatePlannedWorkout(request: UpdatePlannedWorkoutRequest): ApiResult<PlannedWorkout> =
        training.updatePlannedWorkout(request)

    private companion object {
        private const val HRV_BASELINE_DAYS: Long = 28
        private const val RECIPE_PAGE_SIZE: Int = 100
        private const val PROPOSAL_PAGE_SIZE: Int = 20
    }
}
