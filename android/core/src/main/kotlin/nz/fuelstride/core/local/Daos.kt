package nz.fuelstride.core.local

import androidx.room.Dao
import androidx.room.Insert
import androidx.room.OnConflictStrategy
import androidx.room.Query
import kotlinx.coroutines.flow.Flow

@Dao
public interface ResponseCacheDao {
    @Query("SELECT * FROM cached_responses WHERE cacheKey = :cacheKey LIMIT 1")
    public fun observe(cacheKey: String): Flow<CachedResponseEntity?>

    @Query("SELECT * FROM cached_responses WHERE cacheKey = :cacheKey LIMIT 1")
    public suspend fun get(cacheKey: String): CachedResponseEntity?

    @Insert(onConflict = OnConflictStrategy.REPLACE)
    public suspend fun upsert(entity: CachedResponseEntity)

    @Query("DELETE FROM cached_responses WHERE cacheKey = :cacheKey")
    public suspend fun delete(cacheKey: String)

    @Query("DELETE FROM cached_responses WHERE cacheKey LIKE :prefix || '%'")
    public suspend fun deleteByPrefix(prefix: String)

    @Query("SELECT cacheKey FROM cached_responses WHERE area = :area")
    public suspend fun keysForArea(area: String): List<String>

    @Query("DELETE FROM cached_responses WHERE area = :area")
    public suspend fun deleteByArea(area: String)

    @Query("DELETE FROM cached_responses")
    public suspend fun clear()
}

@Dao
public interface OutboxDao {
    @Insert(onConflict = OnConflictStrategy.REPLACE)
    public suspend fun insert(entity: OutboxEntity)

    @Query("SELECT * FROM outbox ORDER BY createdAt ASC, id ASC")
    public fun observePending(): Flow<List<OutboxEntity>>

    @Query("SELECT * FROM outbox ORDER BY createdAt ASC, id ASC")
    public suspend fun pending(): List<OutboxEntity>

    @Query("SELECT * FROM outbox WHERE id = :id LIMIT 1")
    public suspend fun get(id: String): OutboxEntity?

    @Query("UPDATE outbox SET attempts = attempts + 1 WHERE id = :id")
    public suspend fun incrementAttempts(id: String)

    @Query("DELETE FROM outbox WHERE id = :id")
    public suspend fun delete(id: String)

    @Query("DELETE FROM outbox")
    public suspend fun clear()
}

@Dao
public interface SyncCursorDao {
    @Query("SELECT * FROM sync_cursors WHERE area = :area LIMIT 1")
    public fun observe(area: String): Flow<SyncCursorEntity?>

    @Query("SELECT * FROM sync_cursors WHERE area = :area LIMIT 1")
    public suspend fun get(area: String): SyncCursorEntity?

    @Insert(onConflict = OnConflictStrategy.REPLACE)
    public suspend fun upsert(entity: SyncCursorEntity)

    @Query("DELETE FROM sync_cursors WHERE area = :area")
    public suspend fun delete(area: String)

    @Query("DELETE FROM sync_cursors")
    public suspend fun clear()
}
