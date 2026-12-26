package nz.fuelstride.core.repository

import kotlinx.coroutines.flow.Flow
import kotlinx.coroutines.flow.MutableSharedFlow
import kotlinx.coroutines.flow.SharedFlow
import kotlinx.coroutines.flow.asSharedFlow
import nz.fuelstride.core.local.Outbox
import nz.fuelstride.core.local.ResponseCache
import nz.fuelstride.core.model.DailyQuery
import nz.fuelstride.core.model.DailyResponse
import nz.fuelstride.core.model.FitnessTrendResponse
import nz.fuelstride.core.model.FuelstrideJson
import nz.fuelstride.core.model.GetDailyRequest
import nz.fuelstride.core.model.GetFitnessTrendRequest
import nz.fuelstride.core.model.GetPlannedWorkoutMoveOptionsRequest
import nz.fuelstride.core.model.GetTrainingPlanRequest
import nz.fuelstride.core.model.GetWeeklyReviewRequest
import nz.fuelstride.core.model.OkResponse
import nz.fuelstride.core.model.PlannedWorkout
import nz.fuelstride.core.model.PlannedWorkoutMoveOptionsResponse
import nz.fuelstride.core.model.PlannedWorkoutParams
import nz.fuelstride.core.model.StopTrainingPlanRequest
import nz.fuelstride.core.model.TrainingInsightsResponse
import nz.fuelstride.core.model.TrainingPlan
import nz.fuelstride.core.model.TrainingPlanParams
import nz.fuelstride.core.model.UpdatePlannedWorkoutBody
import nz.fuelstride.core.model.UpdatePlannedWorkoutRequest
import nz.fuelstride.core.model.WeeklyReview
import nz.fuelstride.core.model.WeeklyReviewQuery
import nz.fuelstride.core.network.ApiClient
import nz.fuelstride.core.network.ApiResult

/** Training plans, planned workouts, daily summaries and training insights. */
@Suppress("TooManyFunctions")
public class TrainingRepository(
    private val api: ApiClient,
    private val cache: ResponseCache,
    private val outbox: Outbox,
    private val clock: () -> Long = System::currentTimeMillis
) {
    public fun activePlan(): Flow<Loadable<TrainingPlan>> = CachedRead(
        cache = cache,
        cacheKey = ACTIVE_PLAN_KEY,
        area = AREA,
        serializer = TrainingPlan.serializer(),
        clock = clock,
        fetch = { api.getActivePlan() }
    ).observe()

    public fun plan(id: String): Flow<Loadable<TrainingPlan>> = CachedRead(
        cache = cache,
        cacheKey = planKey(id),
        area = AREA,
        serializer = TrainingPlan.serializer(),
        clock = clock,
        fetch = { api.getTrainingPlan(GetTrainingPlanRequest(TrainingPlanParams(id))) }
    ).observe()

    public fun daily(from: String, to: String): Flow<Loadable<DailyResponse>> = CachedRead(
        cache = cache,
        cacheKey = "training:daily:$from:$to",
        area = AREA,
        serializer = DailyResponse.serializer(),
        clock = clock,
        fetch = { api.getDaily(GetDailyRequest(DailyQuery(from = from, to = to))) }
    ).observe()

    public fun fitnessTrend(from: String, to: String): Flow<Loadable<FitnessTrendResponse>> = CachedRead(
        cache = cache,
        cacheKey = "training:fitness:$from:$to",
        area = AREA,
        serializer = FitnessTrendResponse.serializer(),
        clock = clock,
        fetch = { api.getFitnessTrend(GetFitnessTrendRequest(DailyQuery(from = from, to = to))) }
    ).observe()

    public fun insights(): Flow<Loadable<TrainingInsightsResponse>> = CachedRead(
        cache = cache,
        cacheKey = "training:insights",
        area = AREA,
        serializer = TrainingInsightsResponse.serializer(),
        clock = clock,
        fetch = { api.getTrainingInsights() }
    ).observe()

    /** The newest finished week, or the one starting [weekStart]; [Loadable.Empty] before the first. */
    public fun weeklyReview(weekStart: String? = null): Flow<Loadable<WeeklyReview>> = CachedRead(
        cache = cache,
        cacheKey = "training:weekly-review:${weekStart.orEmpty()}",
        area = AREA,
        serializer = WeeklyReview.serializer(),
        clock = clock,
        fetch = { api.getWeeklyReview(GetWeeklyReviewRequest(WeeklyReviewQuery(weekStart))) }
    ).observe()

    private val changes = MutableSharedFlow<Unit>(extraBufferCapacity = 1)

    /** Emits after a plan is stopped or a session moved, so screens already holding it load again. */
    public val planChanges: SharedFlow<Unit> = changes.asSharedFlow()

    /**
     * Stops the plan on the server, then drops every saved answer that described it, so none of
     * them can come back while offline. It needs a connection and is never queued.
     */
    public suspend fun stopPlan(id: String): ApiResult<OkResponse> {
        val result = api.stopTrainingPlan(StopTrainingPlanRequest(TrainingPlanParams(id)))
        if (result is ApiResult.Success) {
            cache.delete(ACTIVE_PLAN_KEY)
            cache.delete(planKey(id))
            cache.deleteByPrefix("nutrition:targets:")
            cache.deleteByPrefix("coach:proposals:")
            changes.tryEmit(Unit)
        }
        return result
    }

    public suspend fun moveOptions(planId: String, workoutId: String): ApiResult<PlannedWorkoutMoveOptionsResponse> =
        api.getPlannedWorkoutMoveOptions(
            GetPlannedWorkoutMoveOptionsRequest(PlannedWorkoutParams(planId, workoutId))
        )

    /**
     * Moves a session to [date] on the server, then updates the saved plan and drops the saved
     * fuel targets. It needs a connection and is never queued: by then the day may not be allowed.
     */
    public suspend fun movePlannedWorkout(planId: String, workoutId: String, date: String): ApiResult<PlannedWorkout> {
        val result = api.updatePlannedWorkout(
            UpdatePlannedWorkoutRequest(
                params = PlannedWorkoutParams(planId, workoutId),
                body = UpdatePlannedWorkoutBody(date = date)
            )
        )
        if (result is ApiResult.Success) {
            updateCachedPlans(planId, workoutId) { result.data }
            cache.deleteByPrefix("nutrition:targets:")
            cache.deleteByPrefix("nutrition:refuel")
            changes.tryEmit(Unit)
        }
        return result
    }

    public suspend fun updatePlannedWorkout(request: UpdatePlannedWorkoutRequest): ApiResult<PlannedWorkout> {
        val result = api.updatePlannedWorkout(request)
        val planId = request.params.id
        val workoutId = request.params.workoutId
        when (result) {
            is ApiResult.Success -> updateCachedPlans(planId, workoutId) { result.data }

            is ApiResult.Offline -> {
                updateCachedPlans(planId, workoutId) { existing ->
                    existing.copy(
                        status = request.body.status ?: existing.status,
                        date = request.body.date ?: existing.date,
                        completedWorkoutId = request.body.completedWorkoutId ?: existing.completedWorkoutId
                    )
                }
                outbox.enqueue(
                    area = AREA,
                    operation = "update-planned-workout",
                    method = "PATCH",
                    path = "/v1/plans/$planId/workouts/$workoutId",
                    body = FuelstrideJson.encodeToString(UpdatePlannedWorkoutBody.serializer(), request.body)
                )
            }

            is ApiResult.Error -> Unit
        }
        return result
    }

    private suspend fun updateCachedPlans(
        planId: String,
        workoutId: String,
        transform: (PlannedWorkout) -> PlannedWorkout
    ) {
        val keys = listOf(ACTIVE_PLAN_KEY, planKey(planId))
        keys.forEach { key ->
            val cached = cache.get(key, TrainingPlan.serializer()) ?: return@forEach
            val plan = cached.data
            val updated = plan.copy(
                weeks = plan.weeks.map { week ->
                    week.copy(
                        days = week.days.map { day ->
                            if (day.id == workoutId) transform(day) else day
                        }
                    )
                }
            )
            cache.put(key, AREA, updated, TrainingPlan.serializer(), clock())
        }
    }

    private fun planKey(id: String): String = "training:plan:$id"

    private companion object {
        private const val AREA = "training"
        private const val ACTIVE_PLAN_KEY = "training:active-plan"
    }
}
