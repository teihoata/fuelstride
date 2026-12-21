package nz.fuelstride.core.repository

import kotlinx.coroutines.flow.Flow
import kotlinx.coroutines.flow.distinctUntilChanged
import kotlinx.coroutines.flow.flow
import kotlinx.serialization.KSerializer
import nz.fuelstride.core.local.ResponseCache
import nz.fuelstride.core.network.ApiResult

/**
 * Stale-while-revalidate read: emit [Loadable.Loading], then a cached value marked stale if
 * there is one, then the fresh response from the API. When the API fails or is offline and a
 * cached value exists, the stale value stays on screen; otherwise an [Loadable.Error] is emitted.
 */
internal class CachedRead<T>(
    private val cache: ResponseCache,
    private val cacheKey: String,
    private val area: String,
    private val serializer: KSerializer<T>,
    private val clock: () -> Long,
    private val fetch: suspend () -> ApiResult<T>
) {
    fun observe(): Flow<Loadable<T>> = flow {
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

            is ApiResult.Error -> {
                if (cached == null) {
                    emit(Loadable.Error(LoadErrorKind.API, result.code, result.message))
                }
            }

            is ApiResult.Offline -> {
                if (cached == null) {
                    emit(Loadable.Error(LoadErrorKind.OFFLINE))
                }
            }
        }
    }.distinctUntilChanged()
}
