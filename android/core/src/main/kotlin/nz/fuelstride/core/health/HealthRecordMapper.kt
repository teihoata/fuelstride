@file:Suppress("MagicNumber", "TooManyFunctions", "ReturnCount")

package nz.fuelstride.core.health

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
import androidx.health.connect.client.records.metadata.Metadata
import java.time.Duration
import java.time.Instant
import nz.fuelstride.core.model.MetricSample
import nz.fuelstride.core.model.MetricType
import nz.fuelstride.core.model.SleepSession
import nz.fuelstride.core.model.SleepStages
import nz.fuelstride.core.model.SourceId
import nz.fuelstride.core.model.Sport
import nz.fuelstride.core.model.Workout

/** The core records mapped from one batch of Health Connect records. */
public data class MappedHealthRecords(
    public val workouts: List<Workout>,
    public val samples: List<MetricSample>,
    public val sleep: List<SleepSession>
) {
    public val total: Int get() = workouts.size + samples.size + sleep.size

    public val isEmpty: Boolean get() = total == 0
}

/**
 * Explicit mapping from Health Connect's exercise type constants to Fuelstride sports.
 * Types without a close match map to [Sport.OTHER] rather than a misleading sport.
 */
public object ExerciseTypeMapper {
    public fun sportFor(exerciseType: Int): Sport = SPORTS[exerciseType] ?: Sport.OTHER

    private val SPORTS: Map<Int, Sport> = mapOf(
        ExerciseSessionRecord.EXERCISE_TYPE_OTHER_WORKOUT to Sport.OTHER,
        ExerciseSessionRecord.EXERCISE_TYPE_BADMINTON to Sport.OTHER,
        ExerciseSessionRecord.EXERCISE_TYPE_BASEBALL to Sport.TEAM_SPORT,
        ExerciseSessionRecord.EXERCISE_TYPE_BASKETBALL to Sport.TEAM_SPORT,
        ExerciseSessionRecord.EXERCISE_TYPE_BIKING to Sport.RIDE,
        ExerciseSessionRecord.EXERCISE_TYPE_BIKING_STATIONARY to Sport.VIRTUAL_RIDE,
        ExerciseSessionRecord.EXERCISE_TYPE_BOOT_CAMP to Sport.HIIT,
        ExerciseSessionRecord.EXERCISE_TYPE_BOXING to Sport.OTHER,
        ExerciseSessionRecord.EXERCISE_TYPE_CALISTHENICS to Sport.STRENGTH,
        ExerciseSessionRecord.EXERCISE_TYPE_CRICKET to Sport.TEAM_SPORT,
        ExerciseSessionRecord.EXERCISE_TYPE_DANCING to Sport.OTHER,
        ExerciseSessionRecord.EXERCISE_TYPE_ELLIPTICAL to Sport.OTHER,
        ExerciseSessionRecord.EXERCISE_TYPE_EXERCISE_CLASS to Sport.OTHER,
        ExerciseSessionRecord.EXERCISE_TYPE_FENCING to Sport.OTHER,
        ExerciseSessionRecord.EXERCISE_TYPE_FOOTBALL_AMERICAN to Sport.TEAM_SPORT,
        ExerciseSessionRecord.EXERCISE_TYPE_FOOTBALL_AUSTRALIAN to Sport.TEAM_SPORT,
        ExerciseSessionRecord.EXERCISE_TYPE_FRISBEE_DISC to Sport.OTHER,
        ExerciseSessionRecord.EXERCISE_TYPE_GOLF to Sport.OTHER,
        ExerciseSessionRecord.EXERCISE_TYPE_GUIDED_BREATHING to Sport.OTHER,
        ExerciseSessionRecord.EXERCISE_TYPE_GYMNASTICS to Sport.OTHER,
        ExerciseSessionRecord.EXERCISE_TYPE_HANDBALL to Sport.TEAM_SPORT,
        ExerciseSessionRecord.EXERCISE_TYPE_HIGH_INTENSITY_INTERVAL_TRAINING to Sport.HIIT,
        ExerciseSessionRecord.EXERCISE_TYPE_HIKING to Sport.HIKE,
        ExerciseSessionRecord.EXERCISE_TYPE_ICE_HOCKEY to Sport.TEAM_SPORT,
        ExerciseSessionRecord.EXERCISE_TYPE_ICE_SKATING to Sport.OTHER,
        ExerciseSessionRecord.EXERCISE_TYPE_MARTIAL_ARTS to Sport.OTHER,
        ExerciseSessionRecord.EXERCISE_TYPE_PADDLING to Sport.PADDLE,
        ExerciseSessionRecord.EXERCISE_TYPE_PARAGLIDING to Sport.OTHER,
        ExerciseSessionRecord.EXERCISE_TYPE_PILATES to Sport.PILATES,
        ExerciseSessionRecord.EXERCISE_TYPE_RACQUETBALL to Sport.OTHER,
        ExerciseSessionRecord.EXERCISE_TYPE_ROCK_CLIMBING to Sport.OTHER,
        ExerciseSessionRecord.EXERCISE_TYPE_ROLLER_HOCKEY to Sport.TEAM_SPORT,
        ExerciseSessionRecord.EXERCISE_TYPE_ROWING to Sport.ROW,
        ExerciseSessionRecord.EXERCISE_TYPE_ROWING_MACHINE to Sport.ROW,
        ExerciseSessionRecord.EXERCISE_TYPE_RUGBY to Sport.TEAM_SPORT,
        ExerciseSessionRecord.EXERCISE_TYPE_RUNNING to Sport.RUN,
        ExerciseSessionRecord.EXERCISE_TYPE_RUNNING_TREADMILL to Sport.RUN,
        ExerciseSessionRecord.EXERCISE_TYPE_SAILING to Sport.OTHER,
        ExerciseSessionRecord.EXERCISE_TYPE_SCUBA_DIVING to Sport.OTHER,
        ExerciseSessionRecord.EXERCISE_TYPE_SKATING to Sport.OTHER,
        ExerciseSessionRecord.EXERCISE_TYPE_SKIING to Sport.SKI,
        ExerciseSessionRecord.EXERCISE_TYPE_SNOWBOARDING to Sport.SKI,
        ExerciseSessionRecord.EXERCISE_TYPE_SNOWSHOEING to Sport.HIKE,
        ExerciseSessionRecord.EXERCISE_TYPE_SOCCER to Sport.TEAM_SPORT,
        ExerciseSessionRecord.EXERCISE_TYPE_SOFTBALL to Sport.TEAM_SPORT,
        ExerciseSessionRecord.EXERCISE_TYPE_SQUASH to Sport.OTHER,
        ExerciseSessionRecord.EXERCISE_TYPE_STAIR_CLIMBING to Sport.OTHER,
        ExerciseSessionRecord.EXERCISE_TYPE_STAIR_CLIMBING_MACHINE to Sport.OTHER,
        ExerciseSessionRecord.EXERCISE_TYPE_STRENGTH_TRAINING to Sport.STRENGTH,
        ExerciseSessionRecord.EXERCISE_TYPE_STRETCHING to Sport.OTHER,
        ExerciseSessionRecord.EXERCISE_TYPE_SURFING to Sport.OTHER,
        ExerciseSessionRecord.EXERCISE_TYPE_SWIMMING_OPEN_WATER to Sport.OPEN_WATER_SWIM,
        ExerciseSessionRecord.EXERCISE_TYPE_SWIMMING_POOL to Sport.SWIM,
        ExerciseSessionRecord.EXERCISE_TYPE_TABLE_TENNIS to Sport.OTHER,
        ExerciseSessionRecord.EXERCISE_TYPE_TENNIS to Sport.OTHER,
        ExerciseSessionRecord.EXERCISE_TYPE_VOLLEYBALL to Sport.TEAM_SPORT,
        ExerciseSessionRecord.EXERCISE_TYPE_WALKING to Sport.WALK,
        ExerciseSessionRecord.EXERCISE_TYPE_WATER_POLO to Sport.TEAM_SPORT,
        ExerciseSessionRecord.EXERCISE_TYPE_WEIGHTLIFTING to Sport.STRENGTH,
        ExerciseSessionRecord.EXERCISE_TYPE_WHEELCHAIR to Sport.OTHER,
        ExerciseSessionRecord.EXERCISE_TYPE_YOGA to Sport.YOGA
    )
}

/** Whether a stored `sourceRecordId` belongs to a Health Connect record that was deleted. */
public fun sourceRecordBelongsTo(sourceRecordId: String, deletedRecordId: String): Boolean =
    sourceRecordId == deletedRecordId || sourceRecordId.startsWith("$deletedRecordId#")

/**
 * Maps Health Connect records to the core model. `userId` is the signed-in Fuelstride user, and
 * the origin package and device are kept for attribution. Health Connect's total-calories record
 * is not uploaded because the core metric model has no total-energy type (D-19).
 */
public class HealthRecordMapper(
    private val userId: String,
    private val idGenerator: () -> String = { UuidV7.generate() }
) {
    public fun map(records: List<Record>): MappedHealthRecords {
        val workouts = mutableListOf<Workout>()
        val samples = mutableListOf<MetricSample>()
        val sleep = mutableListOf<SleepSession>()
        records.forEach { record ->
            when (record) {
                is ExerciseSessionRecord -> mapWorkout(record)?.let(workouts::add)
                is HeartRateRecord -> samples.addAll(mapHeartRate(record))
                is RestingHeartRateRecord -> mapRestingHeartRate(record)?.let(samples::add)
                is HeartRateVariabilityRmssdRecord -> mapHrv(record)?.let(samples::add)
                is SleepSessionRecord -> mapSleep(record)?.let(sleep::add)
                is StepsRecord -> mapSteps(record)?.let(samples::add)
                is Vo2MaxRecord -> mapVo2Max(record)?.let(samples::add)
                is WeightRecord -> mapWeight(record)?.let(samples::add)
                is BodyFatRecord -> mapBodyFat(record)?.let(samples::add)
                is ActiveCaloriesBurnedRecord -> mapActiveEnergy(record)?.let(samples::add)
                is TotalCaloriesBurnedRecord -> Unit
            }
        }
        return MappedHealthRecords(workouts = workouts, samples = samples, sleep = sleep)
    }

    public fun mapWorkout(record: ExerciseSessionRecord): Workout? {
        val recordId = record.recordId() ?: return null
        if (record.endTime.isBefore(record.startTime)) return null
        val notes = listOfNotNull(
            record.title.orEmpty().takeIf { it.isNotBlank() },
            record.notes.orEmpty().takeIf { it.isNotBlank() }
        ).joinToString(separator = "\n").takeIf { it.isNotBlank() }
        return Workout(
            id = idGenerator(),
            userId = userId,
            source = SourceId.HEALTH_CONNECT,
            sourceRecordId = recordId,
            originApp = record.metadata.originApp(),
            originDevice = record.metadata.originDevice(),
            sport = ExerciseTypeMapper.sportFor(record.exerciseType),
            startTime = record.startTime.iso(),
            endTime = record.endTime.iso(),
            durationS = Duration.between(record.startTime, record.endTime).seconds.toDouble(),
            notes = notes
        )
    }

    public fun mapHeartRate(record: HeartRateRecord): List<MetricSample> {
        val recordId = record.recordId() ?: return emptyList()
        return record.samples.mapIndexed { index, sample ->
            val time = sample.time.iso()
            MetricSample(
                id = idGenerator(),
                userId = userId,
                source = SourceId.HEALTH_CONNECT,
                sourceRecordId = "$recordId#${sample.time.toEpochMilli()}#$index",
                type = MetricType.HEART_RATE_BPM,
                value = sample.beatsPerMinute.toDouble(),
                startTime = time,
                endTime = time
            )
        }
    }

    public fun mapRestingHeartRate(record: RestingHeartRateRecord): MetricSample? {
        val recordId = record.recordId() ?: return null
        val time = record.time.iso()
        return instantSample(recordId, MetricType.RESTING_HR, record.beatsPerMinute.toDouble(), time)
    }

    public fun mapHrv(record: HeartRateVariabilityRmssdRecord): MetricSample? {
        val recordId = record.recordId() ?: return null
        val time = record.time.iso()
        return instantSample(recordId, MetricType.HRV_RMSSD_MS, record.heartRateVariabilityMillis, time)
    }

    public fun mapSleep(record: SleepSessionRecord): SleepSession? {
        val recordId = record.recordId() ?: return null
        if (record.endTime.isBefore(record.startTime)) return null
        var awake = 0.0
        var light = 0.0
        var deep = 0.0
        var rem = 0.0
        var staged = false
        record.stages.forEach { stage ->
            val seconds = Duration.between(stage.startTime, stage.endTime).seconds.toDouble()
            if (seconds < 0) return@forEach
            when (stage.stage) {
                SleepSessionRecord.STAGE_TYPE_AWAKE,
                SleepSessionRecord.STAGE_TYPE_AWAKE_IN_BED -> {
                    awake += seconds
                    staged = true
                }

                SleepSessionRecord.STAGE_TYPE_LIGHT,
                SleepSessionRecord.STAGE_TYPE_SLEEPING -> {
                    light += seconds
                    staged = true
                }

                SleepSessionRecord.STAGE_TYPE_DEEP -> {
                    deep += seconds
                    staged = true
                }

                SleepSessionRecord.STAGE_TYPE_REM -> {
                    rem += seconds
                    staged = true
                }
            }
        }
        return SleepSession(
            id = idGenerator(),
            userId = userId,
            source = SourceId.HEALTH_CONNECT,
            sourceRecordId = recordId,
            startTime = record.startTime.iso(),
            endTime = record.endTime.iso(),
            stagesS = if (staged) {
                SleepStages(awake = awake, light = light, deep = deep, rem = rem)
            } else {
                null
            }
        )
    }

    public fun mapSteps(record: StepsRecord): MetricSample? {
        val recordId = record.recordId() ?: return null
        if (record.endTime.isBefore(record.startTime)) return null
        return intervalSample(
            recordId = recordId,
            type = MetricType.STEPS,
            value = record.count.toDouble(),
            start = record.startTime,
            end = record.endTime
        )
    }

    public fun mapVo2Max(record: Vo2MaxRecord): MetricSample? {
        val recordId = record.recordId() ?: return null
        val time = record.time.iso()
        return instantSample(recordId, MetricType.VO2MAX, record.vo2MillilitersPerMinuteKilogram, time)
    }

    public fun mapWeight(record: WeightRecord): MetricSample? {
        val recordId = record.recordId() ?: return null
        val time = record.time.iso()
        return instantSample(recordId, MetricType.WEIGHT_KG, record.weight.inKilograms, time)
    }

    public fun mapBodyFat(record: BodyFatRecord): MetricSample? {
        val recordId = record.recordId() ?: return null
        val time = record.time.iso()
        return instantSample(recordId, MetricType.BODY_FAT_PCT, record.percentage.value, time)
    }

    public fun mapActiveEnergy(record: ActiveCaloriesBurnedRecord): MetricSample? {
        val recordId = record.recordId() ?: return null
        if (record.endTime.isBefore(record.startTime)) return null
        return intervalSample(
            recordId = recordId,
            type = MetricType.ACTIVE_ENERGY_KJ,
            value = record.energy.inKilojoules,
            start = record.startTime,
            end = record.endTime
        )
    }

    private fun instantSample(recordId: String, type: MetricType, value: Double, time: String): MetricSample =
        MetricSample(
            id = idGenerator(),
            userId = userId,
            source = SourceId.HEALTH_CONNECT,
            sourceRecordId = recordId,
            type = type,
            value = value,
            startTime = time,
            endTime = time
        )

    private fun intervalSample(
        recordId: String,
        type: MetricType,
        value: Double,
        start: Instant,
        end: Instant
    ): MetricSample = MetricSample(
        id = idGenerator(),
        userId = userId,
        source = SourceId.HEALTH_CONNECT,
        sourceRecordId = recordId,
        type = type,
        value = value,
        startTime = start.iso(),
        endTime = end.iso()
    )

    private fun Record.recordId(): String? = metadata.id.takeIf { it.isNotBlank() }

    private fun Metadata.originApp(): String? = dataOrigin.packageName.takeIf { it.isNotBlank() }

    private fun Metadata.originDevice(): String? {
        val device = device ?: return null
        return device.model?.takeIf { it.isNotBlank() } ?: device.manufacturer?.takeIf { it.isNotBlank() }
    }
}

private fun Instant.iso(): String = toString()
