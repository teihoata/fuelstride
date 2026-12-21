package nz.fuelstride.core.local

import kotlinx.coroutines.flow.Flow
import kotlinx.coroutines.flow.map

/** Stores the sync cursor (for example a Health Connect changes token) for each area. */
public class SyncCursorStore(
    private val dao: SyncCursorDao,
    private val clock: () -> Long = System::currentTimeMillis
) {
    public fun observe(area: String): Flow<String?> = dao.observe(area).map { entity -> entity?.cursor }

    public suspend fun get(area: String): String? = dao.get(area)?.cursor

    public suspend fun set(area: String, cursor: String?) {
        dao.upsert(
            SyncCursorEntity(
                area = area,
                cursor = cursor,
                updatedAt = clock()
            )
        )
    }

    public suspend fun clear(area: String) {
        dao.delete(area)
    }

    public suspend fun clearAll() {
        dao.clear()
    }
}
