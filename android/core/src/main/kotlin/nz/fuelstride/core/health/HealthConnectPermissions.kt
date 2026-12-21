package nz.fuelstride.core.health

import androidx.health.connect.client.permission.HealthPermission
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
import kotlin.reflect.KClass

/**
 * The Health Connect read permissions Fuelstride requests, and the record types they cover.
 *
 * The history permission allows reads older than 30 days, and the background permission lets the
 * periodic WorkManager sync read while the app is not on screen.
 */
public object HealthConnectPermissions {
    public val recordTypes: Set<KClass<out Record>> = setOf(
        ExerciseSessionRecord::class,
        HeartRateRecord::class,
        RestingHeartRateRecord::class,
        HeartRateVariabilityRmssdRecord::class,
        SleepSessionRecord::class,
        StepsRecord::class,
        Vo2MaxRecord::class,
        WeightRecord::class,
        BodyFatRecord::class,
        ActiveCaloriesBurnedRecord::class,
        TotalCaloriesBurnedRecord::class
    )

    public val recordPermissions: Set<String> = recordTypes.map { type ->
        HealthPermission.getReadPermission(type)
    }.toSet()

    public val historyPermission: String = HealthPermission.PERMISSION_READ_HEALTH_DATA_HISTORY

    public val backgroundPermission: String = HealthPermission.PERMISSION_READ_HEALTH_DATA_IN_BACKGROUND

    public val permissions: Set<String> = recordPermissions + historyPermission + backgroundPermission
}
