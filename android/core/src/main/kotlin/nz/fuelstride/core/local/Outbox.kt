package nz.fuelstride.core.local

import java.util.UUID
import kotlinx.coroutines.flow.Flow
import kotlinx.coroutines.flow.map

/** An offline write waiting to be sent. */
public data class OutboxEntry(
    public val id: String,
    public val area: String,
    public val operation: String,
    public val method: String,
    public val path: String,
    public val body: String?,
    public val idempotencyKey: String?,
    public val createdAt: Long,
    public val attempts: Int
)

/** The offline write queue stored in Room. */
public class Outbox(
    private val dao: OutboxDao,
    private val clock: () -> Long = System::currentTimeMillis,
    private val idGenerator: () -> String = { UUID.randomUUID().toString() }
) {
    public fun observePending(): Flow<List<OutboxEntry>> =
        dao.observePending().map { entries -> entries.map { it.toEntry() } }

    public suspend fun pending(): List<OutboxEntry> = dao.pending().map { it.toEntry() }

    public suspend fun enqueue(
        area: String,
        operation: String,
        method: String,
        path: String,
        body: String? = null,
        idempotencyKey: String? = null
    ): OutboxEntry {
        val entity = OutboxEntity(
            id = idGenerator(),
            area = area,
            operation = operation,
            method = method,
            path = path,
            body = body,
            idempotencyKey = idempotencyKey,
            createdAt = clock(),
            attempts = 0
        )
        dao.insert(entity)
        return entity.toEntry()
    }

    public suspend fun markAttempt(id: String) {
        dao.incrementAttempts(id)
    }

    public suspend fun remove(id: String) {
        dao.delete(id)
    }

    public suspend fun clear() {
        dao.clear()
    }

    private fun OutboxEntity.toEntry(): OutboxEntry = OutboxEntry(
        id = id,
        area = area,
        operation = operation,
        method = method,
        path = path,
        body = body,
        idempotencyKey = idempotencyKey,
        createdAt = createdAt,
        attempts = attempts
    )
}
