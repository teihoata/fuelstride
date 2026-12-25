@file:Suppress(
    "MagicNumber",
    "LongParameterList",
    "LongMethod",
    "CyclomaticComplexMethod",
    "ReturnCount",
    "TooManyFunctions",
    "SwallowedException",
    "TooGenericExceptionCaught"
)

package nz.fuelstride.core.sync

import java.time.Clock
import java.time.Duration
import java.time.Instant
import kotlinx.coroutines.CancellationException
import kotlinx.coroutines.flow.MutableSharedFlow
import kotlinx.coroutines.flow.SharedFlow
import kotlinx.coroutines.flow.asSharedFlow
import kotlinx.coroutines.sync.Mutex
import kotlinx.coroutines.sync.withLock
import kotlinx.serialization.SerializationException
import nz.fuelstride.core.health.HealthChange
import nz.fuelstride.core.health.HealthConnectAvailability
import nz.fuelstride.core.health.HealthConnectPermissions
import nz.fuelstride.core.health.HealthConnectReader
import nz.fuelstride.core.health.HealthRecordMapper
import nz.fuelstride.core.health.MappedHealthRecords
import nz.fuelstride.core.health.UuidV7
import nz.fuelstride.core.health.sourceRecordBelongsTo
import nz.fuelstride.core.local.Outbox
import nz.fuelstride.core.local.OutboxEntry
import nz.fuelstride.core.local.SyncCursorStore
import nz.fuelstride.core.model.ErrorCode
import nz.fuelstride.core.model.FuelstrideJson
import nz.fuelstride.core.model.IngestBatchBody
import nz.fuelstride.core.model.IngestDeletion
import nz.fuelstride.core.model.IngestRecordKind
import nz.fuelstride.core.model.MetricSample
import nz.fuelstride.core.model.SleepSession
import nz.fuelstride.core.model.Workout
import nz.fuelstride.core.network.ApiClient
import nz.fuelstride.core.network.ApiResult

/** Uploads one queued ingest batch with its idempotency key. */
public fun interface HealthBatchUploader {
    public suspend fun upload(entry: OutboxEntry): ApiResult<Unit>
}

/** Sends health ingest batches through the API client's session-authenticated replay path. */
public class ApiHealthBatchUploader(private val api: ApiClient) : HealthBatchUploader {
    override suspend fun upload(entry: OutboxEntry): ApiResult<Unit> =
        api.replay(entry.method, entry.path, entry.body, entry.idempotencyKey)
}

/**
 * Pulls Health Connect changes since the stored changes token (or a full bounded window when there
 * is no token or it expired), writes them to the outbox in batches of at most 500, and uploads the
 * queued batches with idempotency keys.
 */
public class HealthSyncEngine(
    private val reader: HealthConnectReader,
    private val outbox: Outbox,
    private val cursorStore: SyncCursorStore,
    private val uploader: HealthBatchUploader,
    private val userIdProvider: suspend () -> String?,
    private val clock: () -> Instant = { Clock.systemUTC().instant() },
    private val lookback: Duration = DEFAULT_LOOKBACK,
    private val idGenerator: () -> String = { UuidV7.generate() }
) {
    private val recordIndex: HealthRecordIndex = HealthRecordIndex(cursorStore)
    private val syncMutex: Mutex = Mutex()
    private val mutableUploads = MutableSharedFlow<Unit>(extraBufferCapacity = 1)

    /** Emits when a sync has put new health data on the server. */
    public val uploads: SharedFlow<Unit> = mutableUploads.asSharedFlow()

    public suspend fun syncNow(): HealthSyncResult = syncMutex.withLock {
        try {
            syncLocked()
        } catch (e: CancellationException) {
            throw e
        } catch (e: Exception) {
            HealthSyncResult(
                status = HealthSyncStatus.FAILED,
                error = ApiResult.Error(ErrorCode.INTERNAL_ERROR, e.message ?: "Health Connect sync failed")
            )
        }
    }

    private suspend fun syncLocked(): HealthSyncResult {
        val userId = userIdProvider()
        if (userId == null) {
            clearHealthState()
            return HealthSyncResult(status = HealthSyncStatus.NOT_SIGNED_IN)
        }
        val storedUserId = cursorStore.get(SYNC_USER_KEY)
        if (storedUserId != null && storedUserId != userId) {
            clearHealthState()
        }
        if (storedUserId != userId) {
            cursorStore.set(SYNC_USER_KEY, userId)
        }
        val availability = reader.availability()
        if (availability != HealthConnectAvailability.AVAILABLE) {
            return HealthSyncResult(status = HealthSyncStatus.UNAVAILABLE, availability = availability)
        }
        val granted = reader.grantedPermissions()
        val missing = HealthConnectPermissions.permissions - granted
        if (missing.isNotEmpty()) {
            return HealthSyncResult(
                status = HealthSyncStatus.PERMISSION_REQUIRED,
                missingPermissions = missing
            )
        }

        val outcome = readOutcome()
        val indexEntries = recordIndex.load()
        val deletions = resolveDeletions(outcome.deletions, indexEntries)
        val mapper = HealthRecordMapper(userId = userId, idGenerator = idGenerator)
        val mapped = mapper.map(outcome.records)
        registerMappedRecords(indexEntries, mapped)
        val queued = enqueue(mapped, deletions)
        recordIndex.save(indexEntries)
        cursorStore.set(CURSOR_KEY, outcome.nextToken)
        val upload = uploadPending()
        if (upload.uploaded > 0) mutableUploads.tryEmit(Unit)
        return HealthSyncResult(
            status = upload.status,
            recordsRead = mapped.total,
            batchesQueued = queued,
            batchesUploaded = upload.uploaded,
            batchesRemaining = upload.remaining,
            recordsDeleted = outcome.deletions.size,
            tokenReset = outcome.tokenReset,
            error = upload.error
        )
    }

    private suspend fun clearHealthState() {
        outbox.pending().filter { it.area == HEALTH_AREA }.forEach { outbox.remove(it.id) }
        recordIndex.clear()
        cursorStore.clear(CURSOR_KEY)
        cursorStore.clear(SYNC_USER_KEY)
    }

    private suspend fun readOutcome(): ReadOutcome {
        val token = cursorStore.get(CURSOR_KEY)
        if (token == null) return snapshot(tokenReset = false)
        val page = reader.readChanges(token)
        if (page.tokenExpired) return snapshot(tokenReset = true)
        val (records, deletions) = parseChanges(page.changes)
        return ReadOutcome(
            records = records,
            deletions = deletions,
            nextToken = page.nextToken,
            tokenReset = false
        )
    }

    private suspend fun snapshot(tokenReset: Boolean): ReadOutcome {
        val token = reader.createChangesToken()
        val end = clock()
        val records = reader.readRecords(end.minus(lookback), end)
        return ReadOutcome(
            records = records,
            deletions = emptySet(),
            nextToken = token,
            tokenReset = tokenReset
        )
    }

    private fun parseChanges(
        changes: List<HealthChange>
    ): Pair<List<androidx.health.connect.client.records.Record>, Set<String>> {
        val records = mutableListOf<androidx.health.connect.client.records.Record>()
        val deletions = linkedSetOf<String>()
        changes.forEach { change ->
            when (change) {
                is HealthChange.Upserted -> {
                    val recordId = change.record.metadata.id
                    records.removeAll { it.metadata.id == recordId }
                    if (recordId !in deletions) records.add(change.record)
                }

                is HealthChange.Deleted -> {
                    deletions.add(change.recordId)
                    records.removeAll { it.metadata.id == change.recordId }
                }
            }
        }
        return records to deletions
    }

    private suspend fun resolveDeletions(
        deletedIds: Set<String>,
        indexEntries: MutableMap<String, HealthRecordIndexEntry>
    ): List<IngestDeletion> {
        if (deletedIds.isEmpty()) return emptyList()
        removeDeletedFromOutbox(deletedIds)
        val deletions = mutableListOf<IngestDeletion>()
        deletedIds.forEach { deletedId ->
            val entry = indexEntries.remove(deletedId)
            if (entry != null) {
                entry.sourceRecordIds.forEach { sourceRecordId ->
                    deletions.add(IngestDeletion(kind = entry.kind, sourceRecordId = sourceRecordId))
                }
            }
        }
        return deletions
    }

    private fun registerMappedRecords(
        indexEntries: MutableMap<String, HealthRecordIndexEntry>,
        mapped: MappedHealthRecords
    ) {
        mapped.workouts.forEach {
            register(indexEntries, IngestRecordKind.WORKOUT, it.sourceRecordId, it.sourceRecordId)
        }
        mapped.samples.forEach {
            register(indexEntries, IngestRecordKind.SAMPLE, it.sourceRecordId.substringBefore('#'), it.sourceRecordId)
        }
        mapped.sleep.forEach {
            register(indexEntries, IngestRecordKind.SLEEP, it.sourceRecordId, it.sourceRecordId)
        }
    }

    private fun register(
        indexEntries: MutableMap<String, HealthRecordIndexEntry>,
        kind: IngestRecordKind,
        recordKey: String,
        sourceRecordId: String
    ) {
        val existing = indexEntries[recordKey]
        val merged = if (existing != null && existing.kind == kind) {
            (existing.sourceRecordIds + sourceRecordId).distinct()
        } else {
            listOf(sourceRecordId)
        }
        indexEntries[recordKey] = HealthRecordIndexEntry(kind = kind, sourceRecordIds = merged)
    }

    private suspend fun enqueue(mapped: MappedHealthRecords, deletions: List<IngestDeletion>): Int {
        val items = buildList<MappedItem> {
            mapped.workouts.forEach { add(MappedItem.WorkoutItem(it)) }
            mapped.samples.forEach { add(MappedItem.SampleItem(it)) }
            mapped.sleep.forEach { add(MappedItem.SleepItem(it)) }
            deletions.forEach { add(MappedItem.DeletionItem(it)) }
        }
        var queued = 0
        items.chunked(MAX_BATCH_RECORDS).forEach { chunk ->
            val body = IngestBatchBody(
                workouts = chunk.filterIsInstance<MappedItem.WorkoutItem>().map { it.value }.ifEmpty { null },
                samples = chunk.filterIsInstance<MappedItem.SampleItem>().map { it.value }.ifEmpty { null },
                sleep = chunk.filterIsInstance<MappedItem.SleepItem>().map { it.value }.ifEmpty { null },
                deletions = chunk.filterIsInstance<MappedItem.DeletionItem>().map { it.value }.ifEmpty { null }
            )
            outbox.enqueue(
                area = HEALTH_AREA,
                operation = INGEST_OPERATION,
                method = "POST",
                path = INGEST_PATH,
                body = FuelstrideJson.encodeToString(IngestBatchBody.serializer(), body),
                idempotencyKey = idGenerator()
            )
            queued += 1
        }
        return queued
    }

    private suspend fun removeDeletedFromOutbox(deletedIds: Set<String>) {
        val entries = outbox.pending().filter { it.area == HEALTH_AREA }
        entries.forEach { entry ->
            val body = entry.body ?: return@forEach
            val batch = decodeBatch(body) ?: return@forEach
            val workouts = batch.workouts.orEmpty().filterNot { isDeleted(it.sourceRecordId, deletedIds) }
            val samples = batch.samples.orEmpty().filterNot { isDeleted(it.sourceRecordId, deletedIds) }
            val sleep = batch.sleep.orEmpty().filterNot { isDeleted(it.sourceRecordId, deletedIds) }
            val before = batch.workouts.orEmpty().size + batch.samples.orEmpty().size + batch.sleep.orEmpty().size
            val after = workouts.size + samples.size + sleep.size
            if (before == after) return@forEach
            val deletions = batch.deletions.orEmpty()
            outbox.remove(entry.id)
            if (after > 0 || deletions.isNotEmpty()) {
                val updated = IngestBatchBody(
                    workouts = workouts.ifEmpty { null },
                    samples = samples.ifEmpty { null },
                    sleep = sleep.ifEmpty { null },
                    deletions = deletions.ifEmpty { null }
                )
                outbox.enqueue(
                    area = HEALTH_AREA,
                    operation = entry.operation,
                    method = entry.method,
                    path = entry.path,
                    body = FuelstrideJson.encodeToString(IngestBatchBody.serializer(), updated),
                    idempotencyKey = idGenerator()
                )
            }
        }
    }

    private suspend fun uploadPending(): UploadOutcome {
        val entries = outbox.pending().filter { it.area == HEALTH_AREA }
        var uploaded = 0
        entries.forEach { entry ->
            outbox.markAttempt(entry.id)
            when (val result = uploader.upload(entry)) {
                is ApiResult.Success -> {
                    outbox.remove(entry.id)
                    uploaded += 1
                }

                is ApiResult.Offline -> return UploadOutcome(
                    status = HealthSyncStatus.RETRY,
                    uploaded = uploaded,
                    remaining = entries.size - uploaded
                )

                is ApiResult.Error -> return UploadOutcome(
                    status = if (isRetryable(result.code)) HealthSyncStatus.RETRY else HealthSyncStatus.FAILED,
                    uploaded = uploaded,
                    remaining = entries.size - uploaded,
                    error = result
                )
            }
        }
        return UploadOutcome(status = HealthSyncStatus.COMPLETED, uploaded = uploaded, remaining = 0)
    }

    private fun decodeBatch(body: String): IngestBatchBody? = try {
        FuelstrideJson.decodeFromString(IngestBatchBody.serializer(), body)
    } catch (e: SerializationException) {
        null
    } catch (e: IllegalArgumentException) {
        null
    }

    private fun isDeleted(sourceRecordId: String, deletedIds: Set<String>): Boolean =
        deletedIds.any { recordId -> sourceRecordBelongsTo(sourceRecordId, recordId) }

    private fun isRetryable(code: ErrorCode): Boolean = when (code) {
        ErrorCode.RATE_LIMITED, ErrorCode.UPSTREAM_ERROR, ErrorCode.INTERNAL_ERROR -> true
        else -> false
    }

    private data class ReadOutcome(
        val records: List<androidx.health.connect.client.records.Record>,
        val deletions: Set<String>,
        val nextToken: String,
        val tokenReset: Boolean
    )

    private data class UploadOutcome(
        val status: HealthSyncStatus,
        val uploaded: Int,
        val remaining: Int,
        val error: ApiResult.Error? = null
    )

    private sealed interface MappedItem {
        data class WorkoutItem(val value: Workout) : MappedItem

        data class SampleItem(val value: MetricSample) : MappedItem

        data class SleepItem(val value: SleepSession) : MappedItem

        data class DeletionItem(val value: IngestDeletion) : MappedItem
    }

    public companion object {
        public const val HEALTH_AREA: String = "health_connect"

        public const val CURSOR_KEY: String = "health_connect"

        public const val INGEST_PATH: String = "/v1/ingest/batch"

        public const val MAX_BATCH_RECORDS: Int = 500

        public val DEFAULT_LOOKBACK: Duration = Duration.ofDays(30)

        private const val INGEST_OPERATION: String = "ingest-health-batch"

        private const val SYNC_USER_KEY: String = "health_connect_user"
    }
}
