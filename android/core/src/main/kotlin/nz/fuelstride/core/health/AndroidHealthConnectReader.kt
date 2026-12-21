@file:Suppress("MagicNumber")

package nz.fuelstride.core.health

import android.content.Context
import androidx.health.connect.client.HealthConnectClient
import androidx.health.connect.client.changes.DeletionChange
import androidx.health.connect.client.changes.UpsertionChange
import androidx.health.connect.client.records.ActiveCaloriesBurnedRecord
import androidx.health.connect.client.records.BodyFatRecord
import androidx.health.connect.client.records.ExerciseSessionRecord
import androidx.health.connect.client.records.HeartRateRecord
import androidx.health.connect.client.records.HeartRateVariabilityRmssdRecord
import androidx.health.connect.client.records.Record
import androidx.health.connect.client.records.RestingHeartRateRecord
import androidx.health.connect.client.records.SleepSessionRecord
import androidx.health.connect.client.records.StepsRecord
import androidx.health.connect.client.records.TotalCaloriesBurnedRecord
import androidx.health.connect.client.records.Vo2MaxRecord
import androidx.health.connect.client.records.WeightRecord
import androidx.health.connect.client.request.ChangesTokenRequest
import androidx.health.connect.client.request.ReadRecordsRequest
import androidx.health.connect.client.time.TimeRangeFilter
import java.time.Instant
import kotlin.reflect.KClass

/** Reads and watches Health Connect through the stable `connect-client`. */
public class AndroidHealthConnectReader(private val context: Context) : HealthConnectReader {
    private val appContext: Context = context.applicationContext
    private val client: HealthConnectClient? by lazy {
        if (HealthConnectClient.getSdkStatus(appContext) == HealthConnectClient.SDK_AVAILABLE) {
            HealthConnectClient.getOrCreate(appContext)
        } else {
            null
        }
    }

    override suspend fun availability(): HealthConnectAvailability =
        when (HealthConnectClient.getSdkStatus(appContext)) {
            HealthConnectClient.SDK_AVAILABLE -> HealthConnectAvailability.AVAILABLE
            HealthConnectClient.SDK_UNAVAILABLE_PROVIDER_UPDATE_REQUIRED -> HealthConnectAvailability.UPDATE_REQUIRED
            else -> HealthConnectAvailability.UNAVAILABLE
        }

    override suspend fun grantedPermissions(): Set<String> =
        client?.permissionController?.getGrantedPermissions() ?: emptySet()

    override suspend fun createChangesToken(): String {
        val active = requireClient()
        return active.getChangesToken(ChangesTokenRequest(recordTypes = HealthConnectPermissions.recordTypes))
    }

    override suspend fun readChanges(token: String): HealthChangesPage {
        val active = requireClient()
        val changes = mutableListOf<HealthChange>()
        var nextToken = token
        var hasMore = true
        while (hasMore) {
            val response = active.getChanges(nextToken)
            if (response.changesTokenExpired) {
                return HealthChangesPage(
                    changes = emptyList(),
                    nextToken = response.nextChangesToken,
                    tokenExpired = true
                )
            }
            response.changes.forEach { change ->
                when (change) {
                    is UpsertionChange -> changes.add(HealthChange.Upserted(change.record))
                    is DeletionChange -> changes.add(HealthChange.Deleted(change.recordId))
                }
            }
            nextToken = response.nextChangesToken
            hasMore = response.hasMore
        }
        return HealthChangesPage(changes = changes, nextToken = nextToken)
    }

    override suspend fun readRecords(from: Instant, to: Instant): List<Record> {
        val active = requireClient()
        val range = TimeRangeFilter.between(from, to)
        val records = mutableListOf<Record>()
        readAll(active, ExerciseSessionRecord::class, range, records)
        readAll(active, HeartRateRecord::class, range, records)
        readAll(active, RestingHeartRateRecord::class, range, records)
        readAll(active, HeartRateVariabilityRmssdRecord::class, range, records)
        readAll(active, SleepSessionRecord::class, range, records)
        readAll(active, StepsRecord::class, range, records)
        readAll(active, Vo2MaxRecord::class, range, records)
        readAll(active, WeightRecord::class, range, records)
        readAll(active, BodyFatRecord::class, range, records)
        readAll(active, ActiveCaloriesBurnedRecord::class, range, records)
        readAll(active, TotalCaloriesBurnedRecord::class, range, records)
        return records
    }

    private suspend fun <T : Record> readAll(
        active: HealthConnectClient,
        type: KClass<T>,
        range: TimeRangeFilter,
        into: MutableList<Record>
    ) {
        var pageToken: String? = null
        do {
            val response = active.readRecords(
                ReadRecordsRequest(
                    recordType = type,
                    timeRangeFilter = range,
                    ascendingOrder = true,
                    pageSize = PAGE_SIZE,
                    pageToken = pageToken
                )
            )
            into.addAll(response.records)
            pageToken = response.pageToken
        } while (pageToken != null)
    }

    private fun requireClient(): HealthConnectClient =
        requireNotNull(client) { "Health Connect is not available on this device" }

    private companion object {
        private const val PAGE_SIZE: Int = 1000
    }
}
