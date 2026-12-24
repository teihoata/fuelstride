package nz.fuelstride.app.feature.train

import kotlinx.coroutines.flow.Flow
import kotlinx.coroutines.flow.distinctUntilChanged
import kotlinx.coroutines.flow.flow
import kotlinx.serialization.KSerializer
import nz.fuelstride.core.local.ResponseCache
import nz.fuelstride.core.model.ErrorCode
import nz.fuelstride.core.model.ListWorkoutsRequest
import nz.fuelstride.core.model.WorkoutListQuery
import nz.fuelstride.core.model.WorkoutListResponse
import nz.fuelstride.core.network.ApiClient
import nz.fuelstride.core.network.ApiResult
import nz.fuelstride.core.repository.LoadErrorKind
import nz.fuelstride.core.repository.Loadable

/** Cache key shared by Today and Train for the completed-workout history. */
internal const val WORKOUTS_CACHE_KEY: String = "feature:training:workouts:50"
private const val TRAINING_CACHE_AREA: String = "training"
private const val WORKOUT_PAGE_SIZE: Int = 50

/**
 * The same stale-while-revalidate read the core repositories use, for routes the core
 * repositories do not wrap yet (the training insight and workout list reads).
 */
internal fun <T> cachedReadFlow(
    cache: ResponseCache,
    cacheKey: String,
    area: String,
    serializer: KSerializer<T>,
    clock: () -> Long,
    fetch: suspend () -> ApiResult<T>
): Flow<Loadable<T>> = flow {
    emit(Loadable.Loading)
    val cached = cache.get(cacheKey, serializer)
    if (cached != null) {
        emit(Loadable.Content(cached.data, isStale = true))
    }
    when (val result = fetch()) {
        is ApiResult.Success -> {
            cache.put(cacheKey, area, result.data, serializer, clock())
            emit(Loadable.Content(result.data, isStale = false))
        }

        is ApiResult.Error -> when {
            // The thing is gone: that is an answer, so the saved copy goes too.
            result.code == ErrorCode.NOT_FOUND -> {
                cache.delete(cacheKey)
                emit(Loadable.Empty)
            }

            cached != null -> emit(Loadable.Content(cached.data, isStale = true, refreshFailed = true))

            else -> emit(Loadable.Error(LoadErrorKind.API, result.code, result.message))
        }

        is ApiResult.Offline -> if (cached != null) {
            emit(Loadable.Content(cached.data, isStale = true, refreshFailed = true))
        } else {
            emit(Loadable.Error(LoadErrorKind.OFFLINE))
        }
    }
}.distinctUntilChanged()

/** Completed workouts merged across sources, cached for offline display. */
internal fun workoutsFlow(
    api: ApiClient,
    cache: ResponseCache,
    clock: () -> Long
): Flow<Loadable<WorkoutListResponse>> = cachedReadFlow(
    cache = cache,
    cacheKey = WORKOUTS_CACHE_KEY,
    area = TRAINING_CACHE_AREA,
    serializer = WorkoutListResponse.serializer(),
    clock = clock,
    fetch = { api.listWorkouts(ListWorkoutsRequest(WorkoutListQuery(limit = WORKOUT_PAGE_SIZE))) }
)
