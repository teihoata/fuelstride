@file:Suppress("MagicNumber", "LargeClass", "LongMethod")

package nz.fuelstride.core.sync

import androidx.health.connect.client.records.ExerciseSessionRecord
import androidx.health.connect.client.records.HeartRateRecord
import androidx.health.connect.client.records.Record
import androidx.health.connect.client.records.SleepSessionRecord
import androidx.health.connect.client.records.StepsRecord
import androidx.health.connect.client.records.metadata.DataOrigin
import androidx.health.connect.client.records.metadata.Device
import androidx.health.connect.client.records.metadata.Metadata
import io.ktor.client.HttpClient
import io.ktor.client.engine.mock.MockEngine
import io.ktor.client.engine.mock.respond
import io.ktor.client.request.HttpRequestData
import io.ktor.http.HttpHeaders
import io.ktor.http.HttpStatusCode
import io.ktor.http.headersOf
import java.time.Duration
import java.time.Instant
import java.time.ZoneOffset
import kotlinx.coroutines.ExperimentalCoroutinesApi
import kotlinx.coroutines.async
import kotlinx.coroutines.awaitAll
import kotlinx.coroutines.coroutineScope
import kotlinx.coroutines.delay
import kotlinx.coroutines.flow.Flow
import kotlinx.coroutines.flow.flowOf
import kotlinx.coroutines.launch
import kotlinx.coroutines.test.UnconfinedTestDispatcher
import kotlinx.coroutines.test.runTest
import kotlinx.serialization.SerializationException
import nz.fuelstride.core.health.HealthChange
import nz.fuelstride.core.health.HealthChangesPage
import nz.fuelstride.core.health.HealthConnectAvailability
import nz.fuelstride.core.health.HealthConnectPermissions
import nz.fuelstride.core.health.HealthConnectReader
import nz.fuelstride.core.local.Outbox
import nz.fuelstride.core.local.OutboxDao
import nz.fuelstride.core.local.OutboxEntity
import nz.fuelstride.core.local.OutboxEntry
import nz.fuelstride.core.local.SyncCursorDao
import nz.fuelstride.core.local.SyncCursorEntity
import nz.fuelstride.core.local.SyncCursorStore
import nz.fuelstride.core.model.ErrorCode
import nz.fuelstride.core.model.FuelstrideJson
import nz.fuelstride.core.model.IngestBatchBody
import nz.fuelstride.core.model.IngestDeletion
import nz.fuelstride.core.model.IngestRecordKind
import nz.fuelstride.core.model.MetricSample
import nz.fuelstride.core.model.MetricType
import nz.fuelstride.core.model.SourceId
import nz.fuelstride.core.network.ApiClient
import nz.fuelstride.core.network.ApiResult
import nz.fuelstride.core.testing.FakeAuthSession
import org.junit.Assert.assertEquals
import org.junit.Assert.assertFalse
import org.junit.Assert.assertNull
import org.junit.Assert.assertTrue
import org.junit.Test

private const val USER_ID = "01936c8e-1c2a-7000-8000-000000000001"
private val NOW: Instant = Instant.parse("2026-12-20T12:00:00Z")
private val UTC: ZoneOffset = ZoneOffset.UTC
private val WATCH: Device = Device(type = Device.TYPE_WATCH, manufacturer = "Garmin", model = "Forerunner 265")

private fun metadata(id: String): Metadata {
    val base = Metadata.autoRecordedWithId(id, WATCH)
    val field = Metadata::class.java.getDeclaredField("dataOrigin")
    field.isAccessible = true
    field.set(base, DataOrigin("com.garmin.android.apps.connectmobile"))
    return base
}

private fun stepsRecord(id: String): StepsRecord = StepsRecord(
    startTime = Instant.parse("2026-12-20T00:00:00Z"),
    startZoneOffset = UTC,
    endTime = Instant.parse("2026-12-20T06:00:00Z"),
    endZoneOffset = UTC,
    count = 4000L,
    metadata = metadata(id)
)

private fun runRecord(id: String): ExerciseSessionRecord = ExerciseSessionRecord(
    startTime = Instant.parse("2026-12-20T06:00:00Z"),
    startZoneOffset = UTC,
    endTime = Instant.parse("2026-12-20T06:40:00Z"),
    endZoneOffset = UTC,
    metadata = metadata(id),
    exerciseType = ExerciseSessionRecord.EXERCISE_TYPE_RUNNING
)

private fun sleepRecord(id: String): SleepSessionRecord = SleepSessionRecord(
    startTime = Instant.parse("2026-12-19T21:00:00Z"),
    startZoneOffset = UTC,
    endTime = Instant.parse("2026-12-20T05:00:00Z"),
    endZoneOffset = UTC,
    metadata = metadata(id)
)

private fun heartRateRecord(id: String): HeartRateRecord = HeartRateRecord(
    startTime = Instant.parse("2026-12-20T06:00:00Z"),
    startZoneOffset = UTC,
    endTime = Instant.parse("2026-12-20T06:00:10Z"),
    endZoneOffset = UTC,
    samples = listOf(
        HeartRateRecord.Sample(Instant.parse("2026-12-20T06:00:00Z"), 118L),
        HeartRateRecord.Sample(Instant.parse("2026-12-20T06:00:05Z"), 124L)
    ),
    metadata = metadata(id)
)

private class InMemoryOutboxDao : OutboxDao {
    private val entries = linkedMapOf<String, OutboxEntity>()

    override suspend fun insert(entity: OutboxEntity) {
        entries[entity.id] = entity
    }

    private fun snapshot(): List<OutboxEntity> =
        entries.values.sortedWith(compareBy<OutboxEntity> { it.createdAt }.thenBy { it.id })

    override fun observePending(): Flow<List<OutboxEntity>> = flowOf(snapshot())

    override suspend fun pending(): List<OutboxEntity> = snapshot()

    override suspend fun get(id: String): OutboxEntity? = entries[id]

    override suspend fun incrementAttempts(id: String) {
        val existing = entries[id] ?: return
        entries[id] = existing.copy(attempts = existing.attempts + 1)
    }

    override suspend fun delete(id: String) {
        entries.remove(id)
    }

    override suspend fun clear() {
        entries.clear()
    }
}

private class InMemorySyncCursorDao : SyncCursorDao {
    private val entries = linkedMapOf<String, SyncCursorEntity>()

    override fun observe(area: String): Flow<SyncCursorEntity?> = flowOf(entries[area])

    override suspend fun get(area: String): SyncCursorEntity? = entries[area]

    override suspend fun upsert(entity: SyncCursorEntity) {
        entries[entity.area] = entity
    }

    override suspend fun delete(area: String) {
        entries.remove(area)
    }

    override suspend fun clear() {
        entries.clear()
    }
}

private class FakeReader : HealthConnectReader {
    var availability: HealthConnectAvailability = HealthConnectAvailability.AVAILABLE
    var granted: Set<String> = HealthConnectPermissions.permissions
    var createdToken: String = "token-1"
    var createTokenCalls: Int = 0
        private set
    val changesByToken: MutableMap<String, HealthChangesPage> = linkedMapOf()
    var snapshotRecords: List<Record> = emptyList()
    var delayMillis: Long = 0
    var failRecords: Exception? = null
    val changeCalls: MutableList<String> = mutableListOf()
    val snapshotRanges: MutableList<Pair<Instant, Instant>> = mutableListOf()

    override suspend fun availability(): HealthConnectAvailability = availability

    override suspend fun grantedPermissions(): Set<String> = granted

    override suspend fun createChangesToken(): String {
        createTokenCalls += 1
        return createdToken
    }

    override suspend fun readChanges(token: String): HealthChangesPage {
        changeCalls.add(token)
        return changesByToken[token] ?: HealthChangesPage(emptyList(), "next-$token")
    }

    override suspend fun readRecords(from: Instant, to: Instant): List<Record> {
        snapshotRanges.add(from to to)
        if (delayMillis > 0) delay(delayMillis)
        failRecords?.let { throw it }
        return snapshotRecords
    }
}

private class FakeUploader : HealthBatchUploader {
    val outcomes: ArrayDeque<ApiResult<Unit>> = ArrayDeque()
    val attemptedEntries: MutableList<OutboxEntry> = mutableListOf()

    override suspend fun upload(entry: OutboxEntry): ApiResult<Unit> {
        attemptedEntries.add(entry)
        return if (outcomes.isEmpty()) ApiResult.Success(Unit) else outcomes.removeFirst()
    }
}

private class Fixture {
    val reader: FakeReader = FakeReader()
    val outboxDao: InMemoryOutboxDao = InMemoryOutboxDao()
    val cursorDao: InMemorySyncCursorDao = InMemorySyncCursorDao()
    val uploader: FakeUploader = FakeUploader()
    var userId: String? = USER_ID
    var outboxId: Int = 0
    var outboxClock: Long = 1000L
    var uuidCounter: Int = 0

    val outbox: Outbox = Outbox(
        dao = outboxDao,
        clock = { outboxClock++ },
        idGenerator = { "entry-${++outboxId}" }
    )
    val cursors: SyncCursorStore = SyncCursorStore(cursorDao, clock = { 500L })
    val engine: HealthSyncEngine = HealthSyncEngine(
        reader = reader,
        outbox = outbox,
        cursorStore = cursors,
        uploader = uploader,
        userIdProvider = { userId },
        clock = { NOW },
        lookback = Duration.ofDays(30),
        idGenerator = { nextUuid() }
    )

    private fun nextUuid(): String {
        uuidCounter += 1
        return "01936c8e-1c2a-7000-8000-" + uuidCounter.toString().padStart(12, '0')
    }

    fun decodeBody(entry: OutboxEntry): IngestBatchBody {
        val text = requireNotNull(entry.body)
        return FuelstrideJson.decodeFromString(IngestBatchBody.serializer(), text)
    }
}

class HealthSyncEngineTest {
    @OptIn(ExperimentalCoroutinesApi::class)
    @Test
    fun initialSyncReadsWindowQueuesOneBatchAndUploadsIt() = runTest {
        val fixture = Fixture()
        fixture.reader.snapshotRecords = listOf<Record>(
            runRecord("hc-run-1"),
            stepsRecord("hc-steps-1"),
            sleepRecord("hc-sleep-1")
        )

        val uploads = mutableListOf<Unit>()
        backgroundScope.launch(UnconfinedTestDispatcher(testScheduler)) {
            fixture.engine.uploads.collect { uploads += it }
        }

        val result = fixture.engine.syncNow()

        assertEquals("Today reads its data again after an upload", 1, uploads.size)

        assertEquals(HealthSyncStatus.COMPLETED, result.status)
        assertEquals(3, result.recordsRead)
        assertEquals(1, result.batchesQueued)
        assertEquals(1, result.batchesUploaded)
        assertEquals(0, result.batchesRemaining)
        assertFalse(result.tokenReset)
        assertNull(result.error)
        assertEquals("token-1", fixture.cursors.get(HealthSyncEngine.CURSOR_KEY))
        assertEquals(listOf(NOW.minus(Duration.ofDays(30)) to NOW), fixture.reader.snapshotRanges)
        assertTrue(fixture.outbox.pending().isEmpty())

        val entry = fixture.uploader.attemptedEntries.single()
        assertEquals(HealthSyncEngine.HEALTH_AREA, entry.area)
        assertEquals("ingest-health-batch", entry.operation)
        assertEquals("POST", entry.method)
        assertEquals("/v1/ingest/batch", entry.path)
        assertTrue(requireNotNull(entry.idempotencyKey).isNotBlank())
        val batch = fixture.decodeBody(entry)
        assertEquals(listOf("hc-run-1"), batch.workouts.orEmpty().map { it.sourceRecordId })
        assertEquals(listOf("hc-steps-1"), batch.samples.orEmpty().map { it.sourceRecordId })
        assertEquals(listOf("hc-sleep-1"), batch.sleep.orEmpty().map { it.sourceRecordId })
        assertEquals(USER_ID, batch.workouts.orEmpty().single().userId)
    }

    @Test
    fun splitsLargeSyncIntoBatchesOfAtMost500Records() = runTest {
        val fixture = Fixture()
        fixture.reader.snapshotRecords = (1..1001).map { index -> stepsRecord("hc-steps-$index") }

        val result = fixture.engine.syncNow()

        assertEquals(HealthSyncStatus.COMPLETED, result.status)
        assertEquals(1001, result.recordsRead)
        assertEquals(3, result.batchesQueued)
        assertEquals(3, result.batchesUploaded)
        val entries = fixture.uploader.attemptedEntries
        assertEquals(3, entries.size)
        assertEquals(3, entries.map { it.idempotencyKey }.distinct().size)
        val batches = entries.map { fixture.decodeBody(it) }
        assertTrue(
            entries.all { entry ->
                val batch = fixture.decodeBody(entry)
                batch.workouts.orEmpty().size + batch.samples.orEmpty().size +
                    batch.sleep.orEmpty().size in 1..500
            }
        )
        assertEquals(listOf(500, 500, 1), batches.map { it.samples.orEmpty().size })
    }

    @Test
    fun incrementalSyncUsesStoredTokenAndDropsPendingDeletedRecords() = runTest {
        val fixture = Fixture()
        fixture.cursors.set(HealthSyncEngine.CURSOR_KEY, "token-1")
        val pending = fixture.outbox.enqueue(
            area = HealthSyncEngine.HEALTH_AREA,
            operation = "ingest-health-batch",
            method = "POST",
            path = "/v1/ingest/batch",
            body = FuelstrideJson.encodeToString(
                IngestBatchBody.serializer(),
                IngestBatchBody(samples = listOf(sampleWithId("hc-delete"), sampleWithId("hc-keep")))
            ),
            idempotencyKey = "old-key"
        )
        fixture.reader.changesByToken["token-1"] = HealthChangesPage(
            changes = listOf(HealthChange.Deleted("hc-delete"), HealthChange.Upserted(stepsRecord("hc-new"))),
            nextToken = "token-2"
        )

        val result = fixture.engine.syncNow()

        assertEquals(HealthSyncStatus.COMPLETED, result.status)
        assertEquals(listOf("token-1"), fixture.reader.changeCalls)
        assertTrue(fixture.reader.snapshotRanges.isEmpty())
        assertEquals("token-2", fixture.cursors.get(HealthSyncEngine.CURSOR_KEY))
        assertEquals(1, result.recordsRead)
        assertEquals(1, result.recordsDeleted)
        assertEquals(1, result.batchesQueued)
        assertEquals(2, result.batchesUploaded)
        val uploadedIds = fixture.uploader.attemptedEntries.flatMap { entry ->
            val batch = fixture.decodeBody(entry)
            batch.samples.orEmpty().map { it.sourceRecordId }
        }
        assertFalse(uploadedIds.contains("hc-delete"))
        assertTrue(uploadedIds.contains("hc-keep"))
        assertTrue(uploadedIds.contains("hc-new"))
        assertFalse(fixture.outbox.pending().any { it.id == pending.id })
    }

    @Test
    fun deletionRemovesHeartRateSamplePendingInOutbox() = runTest {
        val fixture = Fixture()
        fixture.cursors.set(HealthSyncEngine.CURSOR_KEY, "token-1")
        fixture.outbox.enqueue(
            area = HealthSyncEngine.HEALTH_AREA,
            operation = "ingest-health-batch",
            method = "POST",
            path = "/v1/ingest/batch",
            body = FuelstrideJson.encodeToString(
                IngestBatchBody.serializer(),
                IngestBatchBody(samples = listOf(sampleWithId("hc-hr-1#1766210400000#0")))
            ),
            idempotencyKey = "hr-key"
        )
        fixture.reader.changesByToken["token-1"] = HealthChangesPage(
            changes = listOf(HealthChange.Deleted("hc-hr-1")),
            nextToken = "token-2"
        )

        val result = fixture.engine.syncNow()

        assertEquals(HealthSyncStatus.COMPLETED, result.status)
        assertEquals(1, result.recordsDeleted)
        assertEquals(0, result.batchesUploaded)
        assertTrue(fixture.uploader.attemptedEntries.isEmpty())
        assertTrue(fixture.outbox.pending().isEmpty())
        assertEquals("token-2", fixture.cursors.get(HealthSyncEngine.CURSOR_KEY))
    }

    @Test
    fun retryKeepsQueuedBatchWithSameIdempotencyKey() = runTest {
        val fixture = Fixture()
        fixture.reader.snapshotRecords = listOf(stepsRecord("hc-steps-1"))
        fixture.uploader.outcomes.add(ApiResult.Offline)

        val first = fixture.engine.syncNow()

        assertEquals(HealthSyncStatus.RETRY, first.status)
        assertTrue(first.shouldRetry)
        assertEquals(1, first.batchesQueued)
        assertEquals(0, first.batchesUploaded)
        assertEquals(1, first.batchesRemaining)
        assertEquals("token-1", fixture.cursors.get(HealthSyncEngine.CURSOR_KEY))
        val pending = fixture.outbox.pending().single()
        assertEquals(1, pending.attempts)
        val key = requireNotNull(pending.idempotencyKey)

        fixture.reader.changesByToken["token-1"] = HealthChangesPage(emptyList(), "token-2")
        val second = fixture.engine.syncNow()

        assertEquals(HealthSyncStatus.COMPLETED, second.status)
        assertEquals(1, second.batchesUploaded)
        assertEquals(0, second.batchesRemaining)
        assertEquals(listOf(key, key), fixture.uploader.attemptedEntries.map { it.idempotencyKey })
        assertTrue(fixture.outbox.pending().isEmpty())
        assertEquals("token-2", fixture.cursors.get(HealthSyncEngine.CURSOR_KEY))
    }

    @Test
    fun partialFailureRemovesUploadedBatchAndRetainsTheRest() = runTest {
        val fixture = Fixture()
        fixture.reader.snapshotRecords = (1..600).map { index -> stepsRecord("hc-steps-$index") }
        fixture.uploader.outcomes.addAll(
            listOf(
                ApiResult.Success(Unit),
                ApiResult.Error(ErrorCode.UPSTREAM_ERROR, "Server unavailable")
            )
        )

        val first = fixture.engine.syncNow()

        assertEquals(HealthSyncStatus.RETRY, first.status)
        assertEquals(2, first.batchesQueued)
        assertEquals(1, first.batchesUploaded)
        assertEquals(1, first.batchesRemaining)
        assertEquals(ErrorCode.UPSTREAM_ERROR, first.error?.code)
        val remaining = fixture.outbox.pending().single()
        assertEquals(1, remaining.attempts)

        val second = fixture.engine.syncNow()

        assertEquals(HealthSyncStatus.COMPLETED, second.status)
        assertEquals(1, second.batchesUploaded)
        assertEquals(0, second.batchesRemaining)
        assertTrue(fixture.outbox.pending().isEmpty())
        val uploadedIds = fixture.uploader.attemptedEntries
            .filter { it.attempts == 0 || it.id != remaining.id }
        assertEquals(3, fixture.uploader.attemptedEntries.size)
        assertEquals(2, fixture.uploader.attemptedEntries.map { it.idempotencyKey }.distinct().size)
        assertEquals(2, uploadedIds.size)
    }

    @Test
    fun expiredChangesTokenResetsCursorAndReadsBoundedWindow() = runTest {
        val fixture = Fixture()
        fixture.cursors.set(HealthSyncEngine.CURSOR_KEY, "expired-token")
        fixture.reader.changesByToken["expired-token"] = HealthChangesPage(
            changes = emptyList(),
            nextToken = "ignored-token",
            tokenExpired = true
        )
        fixture.reader.createdToken = "fresh-token"
        fixture.reader.snapshotRecords = listOf<Record>(runRecord("hc-run-1"), stepsRecord("hc-steps-1"))

        val result = fixture.engine.syncNow()

        assertEquals(HealthSyncStatus.COMPLETED, result.status)
        assertTrue(result.tokenReset)
        assertEquals(2, result.recordsRead)
        assertEquals(1, result.batchesQueued)
        assertEquals(1, result.batchesUploaded)
        assertEquals("fresh-token", fixture.cursors.get(HealthSyncEngine.CURSOR_KEY))
        assertEquals(1, fixture.reader.createTokenCalls)
        assertEquals(listOf(NOW.minus(Duration.ofDays(30)) to NOW), fixture.reader.snapshotRanges)
    }

    @Test
    fun deletionAfterUploadQueuesServerDeletionWithRecordKind() = runTest {
        val fixture = Fixture()
        fixture.reader.createdToken = "token-1"
        fixture.reader.snapshotRecords = listOf<Record>(stepsRecord("hc-steps-1"), sleepRecord("hc-sleep-1"))

        val first = fixture.engine.syncNow()
        assertEquals(HealthSyncStatus.COMPLETED, first.status)
        assertEquals(1, first.batchesUploaded)

        fixture.reader.changesByToken["token-1"] = HealthChangesPage(
            changes = listOf(HealthChange.Deleted("hc-steps-1"), HealthChange.Deleted("hc-sleep-1")),
            nextToken = "token-2"
        )
        val second = fixture.engine.syncNow()

        assertEquals(HealthSyncStatus.COMPLETED, second.status)
        assertEquals(2, second.recordsDeleted)
        assertEquals(1, second.batchesQueued)
        assertEquals(1, second.batchesUploaded)
        val deletionBatch = fixture.decodeBody(fixture.uploader.attemptedEntries.last())
        assertEquals(
            listOf(
                IngestRecordKind.SAMPLE to "hc-steps-1",
                IngestRecordKind.SLEEP to "hc-sleep-1"
            ),
            deletionBatch.deletions.orEmpty().map { it.kind to it.sourceRecordId }
        )
        assertEquals(null, deletionBatch.workouts)
        assertEquals(null, deletionBatch.samples)
        assertEquals(null, deletionBatch.sleep)
    }

    @Test
    fun deletingHeartRateRecordQueuesDeletionForEachMappedSample() = runTest {
        val fixture = Fixture()
        fixture.reader.createdToken = "token-1"
        fixture.reader.snapshotRecords = listOf<Record>(heartRateRecord("hc-hr-1"))

        val first = fixture.engine.syncNow()
        assertEquals(HealthSyncStatus.COMPLETED, first.status)
        val firstBatch = fixture.decodeBody(fixture.uploader.attemptedEntries.single())
        val sampleIds = firstBatch.samples.orEmpty().map { it.sourceRecordId }
        assertEquals(2, sampleIds.size)
        assertTrue(sampleIds.all { it.startsWith("hc-hr-1#") })

        fixture.reader.changesByToken["token-1"] = HealthChangesPage(
            changes = listOf(HealthChange.Deleted("hc-hr-1")),
            nextToken = "token-2"
        )
        val second = fixture.engine.syncNow()

        assertEquals(HealthSyncStatus.COMPLETED, second.status)
        assertEquals(1, second.recordsDeleted)
        val secondBatch = fixture.decodeBody(fixture.uploader.attemptedEntries.last())
        assertEquals(sampleIds.sorted(), secondBatch.deletions.orEmpty().map { it.sourceRecordId }.sorted())
        assertTrue(secondBatch.deletions.orEmpty().all { it.kind == IngestRecordKind.SAMPLE })
    }

    @Test
    fun pendingBatchRewritePreservesQueuedDeletions() = runTest {
        val fixture = Fixture()
        fixture.cursors.set(HealthSyncEngine.CURSOR_KEY, "token-1")
        fixture.outbox.enqueue(
            area = HealthSyncEngine.HEALTH_AREA,
            operation = "ingest-health-batch",
            method = "POST",
            path = "/v1/ingest/batch",
            body = FuelstrideJson.encodeToString(
                IngestBatchBody.serializer(),
                IngestBatchBody(
                    samples = listOf(sampleWithId("hc-delete")),
                    deletions = listOf(IngestDeletion(IngestRecordKind.WORKOUT, "hc-other"))
                )
            ),
            idempotencyKey = "mixed-key"
        )
        fixture.reader.changesByToken["token-1"] = HealthChangesPage(
            changes = listOf(HealthChange.Deleted("hc-delete")),
            nextToken = "token-2"
        )

        val result = fixture.engine.syncNow()

        assertEquals(HealthSyncStatus.COMPLETED, result.status)
        assertEquals(1, result.batchesUploaded)
        val uploaded = fixture.decodeBody(fixture.uploader.attemptedEntries.single())
        assertNull(uploaded.samples)
        assertEquals(
            listOf(IngestRecordKind.WORKOUT to "hc-other"),
            uploaded.deletions.orEmpty().map { it.kind to it.sourceRecordId }
        )
    }

    @Test
    fun readerExceptionBecomesFailedResultInsteadOfCrashing() = runTest {
        val fixture = Fixture()
        fixture.reader.failRecords = IllegalStateException("Health Connect unavailable")

        val result = fixture.engine.syncNow()

        assertEquals(HealthSyncStatus.FAILED, result.status)
        assertEquals(ErrorCode.INTERNAL_ERROR, result.error?.code)
        assertEquals("Health Connect unavailable", result.error?.message)
        assertTrue(fixture.outbox.pending().isEmpty())
        assertNull(fixture.cursors.get(HealthSyncEngine.CURSOR_KEY))
    }

    @Test
    fun concurrentSyncsAreSerialized() = runTest {
        val fixture = Fixture()
        fixture.reader.delayMillis = 100
        fixture.reader.snapshotRecords = listOf<Record>(stepsRecord("hc-steps-1"))

        val results = coroutineScope {
            listOf(
                async { fixture.engine.syncNow() },
                async { fixture.engine.syncNow() }
            ).awaitAll()
        }

        assertTrue(results.all { it.status == HealthSyncStatus.COMPLETED })
        assertEquals(1, fixture.reader.createTokenCalls)
        assertEquals(1, fixture.uploader.attemptedEntries.size)
        assertEquals(1, results.sumOf { it.batchesQueued })
    }

    @Test
    fun accountChangeClearsPreviousUsersHealthSyncState() = runTest {
        val fixture = Fixture()
        fixture.reader.createdToken = "token-a"
        fixture.reader.snapshotRecords = listOf<Record>(stepsRecord("hc-steps-a"))
        fixture.uploader.outcomes.add(ApiResult.Offline)
        val first = fixture.engine.syncNow()
        assertEquals(HealthSyncStatus.RETRY, first.status)
        assertEquals(1, fixture.outbox.pending().size)

        fixture.userId = "01936c8e-1c2a-7000-8000-000000000002"
        fixture.reader.createdToken = "token-b"
        fixture.reader.snapshotRecords = emptyList()
        val second = fixture.engine.syncNow()

        assertEquals(HealthSyncStatus.COMPLETED, second.status)
        assertEquals(0, second.batchesQueued)
        assertEquals(0, second.batchesUploaded)
        assertTrue(fixture.outbox.pending().isEmpty())
        assertEquals("token-b", fixture.cursors.get(HealthSyncEngine.CURSOR_KEY))
        assertEquals(1, fixture.uploader.attemptedEntries.size)
    }

    @Test
    fun signOutClearsQueuedHealthDataAndCursor() = runTest {
        val fixture = Fixture()
        fixture.reader.createdToken = "token-a"
        fixture.reader.snapshotRecords = listOf<Record>(stepsRecord("hc-steps-a"))
        fixture.uploader.outcomes.add(ApiResult.Offline)
        fixture.engine.syncNow()
        assertTrue(fixture.outbox.pending().isNotEmpty())

        fixture.userId = null
        val signedOut = fixture.engine.syncNow()

        assertEquals(HealthSyncStatus.NOT_SIGNED_IN, signedOut.status)
        assertTrue(fixture.outbox.pending().isEmpty())
        assertNull(fixture.cursors.get(HealthSyncEngine.CURSOR_KEY))
        assertNull(fixture.cursors.get(HealthRecordIndex.INDEX_KEY))
    }

    @Test
    fun nonRetryableApiErrorFailsAndKeepsBatch() = runTest {
        val fixture = Fixture()
        fixture.reader.snapshotRecords = listOf(stepsRecord("hc-steps-1"))
        fixture.uploader.outcomes.add(ApiResult.Error(ErrorCode.VALIDATION_ERROR, "Bad record"))

        val result = fixture.engine.syncNow()

        assertEquals(HealthSyncStatus.FAILED, result.status)
        assertFalse(result.shouldRetry)
        assertEquals(ErrorCode.VALIDATION_ERROR, result.error?.code)
        assertEquals(1, result.batchesRemaining)
        assertEquals(1, fixture.outbox.pending().size)
        assertEquals(1, fixture.outbox.pending().single().attempts)
    }

    @Test
    fun unavailablePermissionAndSignedOutStopBeforeReading() = runTest {
        val unavailable = Fixture()
        unavailable.reader.availability = HealthConnectAvailability.UPDATE_REQUIRED
        val unavailableResult = unavailable.engine.syncNow()
        assertEquals(HealthSyncStatus.UNAVAILABLE, unavailableResult.status)
        assertEquals(HealthConnectAvailability.UPDATE_REQUIRED, unavailableResult.availability)
        assertEquals(0, unavailable.reader.createTokenCalls)
        assertNull(unavailable.cursors.get(HealthSyncEngine.CURSOR_KEY))

        val denied = Fixture()
        denied.reader.granted = HealthConnectPermissions.permissions - "android.permission.health.READ_SLEEP"
        val deniedResult = denied.engine.syncNow()
        assertEquals(HealthSyncStatus.PERMISSION_REQUIRED, deniedResult.status)
        assertEquals(setOf("android.permission.health.READ_SLEEP"), deniedResult.missingPermissions)
        assertEquals(0, denied.reader.createTokenCalls)
        assertNull(denied.cursors.get(HealthSyncEngine.CURSOR_KEY))

        val signedOut = Fixture()
        signedOut.userId = null
        val signedOutResult = signedOut.engine.syncNow()
        assertEquals(HealthSyncStatus.NOT_SIGNED_IN, signedOutResult.status)
        assertEquals(0, signedOut.reader.createTokenCalls)
        assertTrue(signedOut.reader.snapshotRanges.isEmpty())
    }

    @Test
    fun apiUploaderSendsIdempotencyKeyHeaderAndAuth() = runTest {
        var captured: HttpRequestData? = null
        val engine = MockEngine { request ->
            captured = request
            respond(
                """{"workouts":0,"samples":1,"sleep":0}""",
                HttpStatusCode.OK,
                headersOf(HttpHeaders.ContentType, "application/json")
            )
        }
        val client = HttpClient(engine) { expectSuccess = false }
        try {
            val api = ApiClient(client, "https://api.example.test", FakeAuthSession("access-token"))
            val uploader = ApiHealthBatchUploader(api)
            val entry = OutboxEntry(
                id = "entry-1",
                area = HealthSyncEngine.HEALTH_AREA,
                operation = "ingest-health-batch",
                method = "POST",
                path = "/v1/ingest/batch",
                body = """{"samples":[]}""",
                idempotencyKey = "key-123",
                createdAt = 1L,
                attempts = 0
            )
            val result = uploader.upload(entry)
            assertEquals(ApiResult.Success(Unit), result)
            val request = requireNotNull(captured)
            assertEquals("POST", request.method.value)
            assertEquals("/v1/ingest/batch", request.url.encodedPath)
            assertEquals("key-123", request.headers["Idempotency-Key"])
            assertEquals("Bearer access-token", request.headers[HttpHeaders.Authorization])
        } finally {
            client.close()
        }
    }
}

private fun sampleWithId(id: String): MetricSample = MetricSample(
    id = "01936c8e-1c2a-7000-8000-000000000099",
    userId = USER_ID,
    source = SourceId.HEALTH_CONNECT,
    sourceRecordId = id,
    type = MetricType.STEPS,
    value = 10.0,
    startTime = "2026-12-20T00:00:00Z",
    endTime = "2026-12-20T01:00:00Z"
)
