package nz.fuelstride.core.local

import kotlinx.coroutines.flow.Flow
import kotlinx.coroutines.flow.map
import kotlinx.serialization.KSerializer
import kotlinx.serialization.SerializationException
import nz.fuelstride.core.model.FuelstrideJson

/** A decoded cached response and when it was fetched. */
public data class CachedResponse<T>(public val data: T, public val fetchedAt: Long)

/** Reads and writes typed JSON responses in the Room cache. */
public class ResponseCache(private val dao: ResponseCacheDao) {
    public fun <T> observe(cacheKey: String, serializer: KSerializer<T>): Flow<CachedResponse<T>?> =
        dao.observe(cacheKey).map { entity ->
            entity?.let { decodeEntry(it, serializer) }
        }

    public suspend fun <T> get(cacheKey: String, serializer: KSerializer<T>): CachedResponse<T>? {
        val entity = dao.get(cacheKey) ?: return null
        return decodeEntry(entity, serializer)
    }

    public suspend fun <T> put(cacheKey: String, area: String, value: T, serializer: KSerializer<T>, fetchedAt: Long) {
        val payload = FuelstrideJson.encodeToString(serializer, value)
        dao.upsert(
            CachedResponseEntity(
                cacheKey = cacheKey,
                area = area,
                payload = payload,
                fetchedAt = fetchedAt
            )
        )
    }

    public suspend fun keysForArea(area: String): List<String> = dao.keysForArea(area)

    public suspend fun delete(cacheKey: String) {
        dao.delete(cacheKey)
    }

    /** Deletes every saved answer whose key starts with [prefix]. */
    public suspend fun deleteByPrefix(prefix: String) {
        dao.deleteByPrefix(prefix)
    }

    public suspend fun clearArea(area: String) {
        dao.deleteByArea(area)
    }

    public suspend fun clear() {
        dao.clear()
    }

    @Suppress("SwallowedException")
    private fun <T> decodeEntry(entity: CachedResponseEntity, serializer: KSerializer<T>): CachedResponse<T>? = try {
        CachedResponse(
            data = FuelstrideJson.decodeFromString(serializer, entity.payload),
            fetchedAt = entity.fetchedAt
        )
    } catch (e: SerializationException) {
        null
    } catch (e: IllegalArgumentException) {
        null
    }
}
