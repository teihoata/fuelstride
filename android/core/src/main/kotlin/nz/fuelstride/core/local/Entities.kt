package nz.fuelstride.core.local

import androidx.room.Entity
import androidx.room.PrimaryKey

/** One cached JSON response with the wall-clock time it was fetched. */
@Entity(tableName = "cached_responses")
public data class CachedResponseEntity(
    @PrimaryKey public val cacheKey: String,
    public val area: String,
    public val payload: String,
    public val fetchedAt: Long
)

/** A write made while offline, kept until it can be sent to the API. */
@Entity(tableName = "outbox")
public data class OutboxEntity(
    @PrimaryKey public val id: String,
    public val area: String,
    public val operation: String,
    public val method: String,
    public val path: String,
    public val body: String?,
    public val idempotencyKey: String?,
    public val createdAt: Long,
    public val attempts: Int = 0
)

/** The last sync cursor seen for an area or data type. */
@Entity(tableName = "sync_cursors")
public data class SyncCursorEntity(
    @PrimaryKey public val area: String,
    public val cursor: String?,
    public val updatedAt: Long
)
