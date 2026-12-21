@file:Suppress("MagicNumber")

package nz.fuelstride.core.sync

import android.app.Application
import android.content.Context
import androidx.health.connect.client.records.StepsRecord
import androidx.health.connect.client.records.metadata.DataOrigin
import androidx.health.connect.client.records.metadata.Device
import androidx.health.connect.client.records.metadata.Metadata
import androidx.test.core.app.ApplicationProvider
import androidx.test.ext.junit.runners.AndroidJUnit4
import androidx.work.BackoffPolicy
import androidx.work.ListenableWorker
import androidx.work.NetworkType
import androidx.work.WorkManager
import androidx.work.testing.TestListenableWorkerBuilder
import androidx.work.testing.WorkManagerTestInitHelper
import java.time.Instant
import java.time.ZoneOffset
import java.util.concurrent.TimeUnit
import kotlinx.coroutines.CoroutineScope
import kotlinx.coroutines.Dispatchers
import kotlinx.coroutines.flow.Flow
import kotlinx.coroutines.flow.flowOf
import kotlinx.coroutines.test.runTest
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
import nz.fuelstride.core.network.ApiResult
import org.junit.Assert.assertEquals
import org.junit.Assert.assertTrue
import org.junit.Before
import org.junit.Test
import org.junit.runner.RunWith
import org.robolectric.annotation.Config

class TestSyncApplication : Application(), HealthSyncHost {
    lateinit var engine: HealthSyncEngine

    override val healthSyncEngine: HealthSyncEngine
        get() = engine
}

private class SchedulerReader : HealthConnectReader {
    var records: List<androidx.health.connect.client.records.Record> = emptyList()

    override suspend fun availability(): HealthConnectAvailability = HealthConnectAvailability.AVAILABLE

    override suspend fun grantedPermissions(): Set<String> = HealthConnectPermissions.permissions

    override suspend fun createChangesToken(): String = "token-1"

    override suspend fun readChanges(token: String): HealthChangesPage = HealthChangesPage(emptyList(), "token-2")

    override suspend fun readRecords(from: Instant, to: Instant) = records
}

private class SchedulerUploader : HealthBatchUploader {
    var result: ApiResult<Unit> = ApiResult.Success(Unit)

    override suspend fun upload(entry: OutboxEntry): ApiResult<Unit> = result
}

private class SchedulerOutboxDao : OutboxDao {
    private val entries = linkedMapOf<String, OutboxEntity>()

    override suspend fun insert(entity: OutboxEntity) {
        entries[entity.id] = entity
    }

    override fun observePending(): Flow<List<OutboxEntity>> = flowOf(pending())

    override suspend fun pending(): List<OutboxEntity> = entries.values.toList()

    override suspend fun get(id: String): OutboxEntity? = entries[id]

    override suspend fun incrementAttempts(id: String) {
        entries[id]?.let { entries[id] = it.copy(attempts = it.attempts + 1) }
    }

    override suspend fun delete(id: String) {
        entries.remove(id)
    }

    override suspend fun clear() {
        entries.clear()
    }
}

private class SchedulerCursorDao : SyncCursorDao {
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

private class SchedulerFixture {
    val reader = SchedulerReader()
    val uploader = SchedulerUploader()
    private var entryId = 0
    private var uuid = 0
    val engine = HealthSyncEngine(
        reader = reader,
        outbox = Outbox(SchedulerOutboxDao(), clock = { 1L }, idGenerator = { "entry-${++entryId}" }),
        cursorStore = SyncCursorStore(SchedulerCursorDao(), clock = { 1L }),
        uploader = uploader,
        userIdProvider = { "01936c8e-1c2a-7000-8000-000000000001" },
        clock = { Instant.parse("2026-12-20T12:00:00Z") },
        idGenerator = {
            uuid += 1
            "01936c8e-1c2a-7000-8000-" + uuid.toString().padStart(12, '0')
        }
    )
}

@RunWith(AndroidJUnit4::class)
@Config(sdk = [36], application = TestSyncApplication::class)
class HealthSyncSchedulerTest {
    private lateinit var context: Context
    private lateinit var app: TestSyncApplication

    @Before
    fun setUp() {
        context = ApplicationProvider.getApplicationContext()
        app = context.applicationContext as TestSyncApplication
        WorkManagerTestInitHelper.initializeTestWorkManager(context)
    }

    @Test
    fun periodicRequestHasNetworkConstraintBackoffAndInterval() {
        val fixture = SchedulerFixture()
        val scheduler = HealthSyncScheduler(context, fixture.engine, CoroutineScope(Dispatchers.Unconfined))
        val request = scheduler.periodicRequest()

        assertEquals(NetworkType.CONNECTED, request.workSpec.constraints.requiredNetworkType)
        assertEquals(BackoffPolicy.EXPONENTIAL, request.workSpec.backoffPolicy)
        assertEquals(
            TimeUnit.SECONDS.toMillis(HealthSyncScheduler.BACKOFF_SECONDS),
            request.workSpec.backoffDelayDuration
        )
        assertEquals(
            TimeUnit.HOURS.toMillis(HealthSyncScheduler.REPEAT_INTERVAL_HOURS),
            request.workSpec.intervalDuration
        )
        assertTrue(request.tags.contains(HealthSyncScheduler.HEALTH_SYNC_TAG))
    }

    @Test
    fun schedulesOneUniquePeriodicWork() {
        val fixture = SchedulerFixture()
        val scheduler = HealthSyncScheduler(context, fixture.engine, CoroutineScope(Dispatchers.Unconfined))

        scheduler.schedulePeriodic()
        scheduler.schedulePeriodic()

        val infos = WorkManager.getInstance(context)
            .getWorkInfosForUniqueWork(HealthSyncScheduler.PERIODIC_WORK_NAME)
            .get()
        assertEquals(1, infos.size)
        assertEquals(NetworkType.CONNECTED, infos.single().constraints.requiredNetworkType)
    }

    @Test
    fun workerReturnsSuccessRetryAndFailureFromSyncResult() = runTest {
        val success = SchedulerFixture()
        app.engine = success.engine
        val successWorker = TestListenableWorkerBuilder<HealthSyncWorker>(context).build()
        assertEquals(ListenableWorker.Result.success(), successWorker.doWork())

        val retry = SchedulerFixture()
        retry.uploader.result = ApiResult.Offline
        retry.reader.records = listOf(
            StepsRecord(
                Instant.parse("2026-12-20T00:00:00Z"),
                ZoneOffset.UTC,
                Instant.parse("2026-12-20T01:00:00Z"),
                ZoneOffset.UTC,
                1000L,
                Metadata(
                    Metadata.RECORDING_METHOD_AUTOMATICALLY_RECORDED,
                    "hc-steps-1",
                    DataOrigin("com.garmin.android.apps.connectmobile"),
                    Instant.parse("2026-12-20T02:00:00Z"),
                    null,
                    0L,
                    Device(Device.TYPE_WATCH)
                )
            )
        )
        app.engine = retry.engine
        val retryWorker = TestListenableWorkerBuilder<HealthSyncWorker>(context).build()
        assertEquals(ListenableWorker.Result.retry(), retryWorker.doWork())

        val failure = SchedulerFixture()
        failure.uploader.result = ApiResult.Error(ErrorCode.VALIDATION_ERROR, "Bad batch")
        failure.reader.records = retry.reader.records
        app.engine = failure.engine
        val failureWorker = TestListenableWorkerBuilder<HealthSyncWorker>(context).build()
        assertEquals(ListenableWorker.Result.failure(), failureWorker.doWork())
    }
}
