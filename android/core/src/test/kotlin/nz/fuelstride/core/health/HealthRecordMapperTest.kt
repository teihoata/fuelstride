@file:Suppress("MagicNumber", "LargeClass", "LongMethod")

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
import androidx.health.connect.client.records.metadata.DataOrigin
import androidx.health.connect.client.records.metadata.Device
import androidx.health.connect.client.records.metadata.Metadata
import androidx.health.connect.client.units.Energy
import androidx.health.connect.client.units.Mass
import androidx.health.connect.client.units.Percentage
import java.time.Instant
import java.time.ZoneOffset
import nz.fuelstride.core.model.MetricType
import nz.fuelstride.core.model.SourceId
import nz.fuelstride.core.model.Sport
import org.junit.Assert.assertEquals
import org.junit.Assert.assertNull
import org.junit.Assert.assertTrue
import org.junit.Test

private const val USER_ID = "01936c8e-1c2a-7000-8000-000000000001"
private val UTC: ZoneOffset = ZoneOffset.UTC
private val WATCH: Device = Device(
    type = Device.TYPE_WATCH,
    manufacturer = "Garmin",
    model = "Forerunner 265"
)

private class SequenceIds {
    private var next: Int = 0

    fun next(): String {
        next += 1
        return "01936c8e-1c2a-7000-8000-" + next.toString().padStart(12, '0')
    }
}

private fun metadata(id: String, origin: String = "com.garmin.android.apps.connectmobile"): Metadata {
    val base = if (id.isEmpty()) Metadata.autoRecorded(WATCH) else Metadata.autoRecordedWithId(id, WATCH)
    val field = Metadata::class.java.getDeclaredField("dataOrigin")
    field.isAccessible = true
    field.set(base, DataOrigin(origin))
    return base
}

private fun mapper(): HealthRecordMapper = HealthRecordMapper(USER_ID, SequenceIds()::next)

class HealthRecordMapperTest {
    @Test
    fun mapsExerciseSessionToWorkoutWithOriginAndSport() {
        val record = ExerciseSessionRecord(
            startTime = Instant.parse("2026-12-20T06:00:00Z"),
            startZoneOffset = UTC,
            endTime = Instant.parse("2026-12-20T06:50:00Z"),
            endZoneOffset = UTC,
            metadata = metadata("hc-run-1"),
            exerciseType = ExerciseSessionRecord.EXERCISE_TYPE_RUNNING,
            title = "Morning run",
            notes = "Easy hills"
        )
        val mapped = mapper().mapWorkout(record)
        requireNotNull(mapped)
        assertEquals(USER_ID, mapped.userId)
        assertEquals(SourceId.HEALTH_CONNECT, mapped.source)
        assertEquals("hc-run-1", mapped.sourceRecordId)
        assertEquals("com.garmin.android.apps.connectmobile", mapped.originApp)
        assertEquals("Forerunner 265", mapped.originDevice)
        assertEquals(Sport.RUN, mapped.sport)
        assertEquals("2026-12-20T06:00:00Z", mapped.startTime)
        assertEquals("2026-12-20T06:50:00Z", mapped.endTime)
        assertEquals(3000.0, mapped.durationS, 0.0)
        assertEquals("Morning run\nEasy hills", mapped.notes)
    }

    @Test
    fun mapsEveryExerciseTypeExplicitly() {
        val expected = mapOf(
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
        expected.forEach { (healthConnectType, sport) ->
            assertEquals(
                "Sport for exercise type $healthConnectType",
                sport,
                ExerciseTypeMapper.sportFor(healthConnectType)
            )
        }
        assertEquals(Sport.OTHER, ExerciseTypeMapper.sportFor(999))
    }

    @Test
    fun mapsHeartRateSeriesToSamplesWithUniqueRecordIds() {
        val record = HeartRateRecord(
            startTime = Instant.parse("2026-12-20T06:00:00Z"),
            startZoneOffset = UTC,
            endTime = Instant.parse("2026-12-20T06:00:10Z"),
            endZoneOffset = UTC,
            samples = listOf(
                HeartRateRecord.Sample(Instant.parse("2026-12-20T06:00:00Z"), 118L),
                HeartRateRecord.Sample(Instant.parse("2026-12-20T06:00:05Z"), 124L)
            ),
            metadata = metadata("hc-hr-1")
        )
        val samples = mapper().mapHeartRate(record)
        assertEquals(2, samples.size)
        assertEquals(MetricType.HEART_RATE_BPM, samples[0].type)
        assertEquals(118.0, samples[0].value, 0.0)
        assertEquals("2026-12-20T06:00:00Z", samples[0].startTime)
        assertEquals("2026-12-20T06:00:00Z", samples[0].endTime)
        assertEquals(124.0, samples[1].value, 0.0)
        assertEquals(2, samples.map { it.sourceRecordId }.distinct().size)
        assertTrue(samples[0].sourceRecordId.startsWith("hc-hr-1#"))
    }

    @Test
    fun mapsRestingHeartRateAndHrv() {
        val resting = RestingHeartRateRecord(
            time = Instant.parse("2026-12-20T05:00:00Z"),
            zoneOffset = UTC,
            beatsPerMinute = 48L,
            metadata = metadata("hc-rhr-1")
        )
        val rhr = mapper().mapRestingHeartRate(resting)
        requireNotNull(rhr)
        assertEquals(MetricType.RESTING_HR, rhr.type)
        assertEquals(48.0, rhr.value, 0.0)
        assertEquals("hc-rhr-1", rhr.sourceRecordId)
        assertEquals("2026-12-20T05:00:00Z", rhr.startTime)

        val hrvRecord = HeartRateVariabilityRmssdRecord(
            time = Instant.parse("2026-12-20T05:00:00Z"),
            zoneOffset = UTC,
            heartRateVariabilityMillis = 62.5,
            metadata = metadata("hc-hrv-1")
        )
        val hrv = mapper().mapHrv(hrvRecord)
        requireNotNull(hrv)
        assertEquals(MetricType.HRV_RMSSD_MS, hrv.type)
        assertEquals(62.5, hrv.value, 0.0)
        assertEquals("2026-12-20T05:00:00Z", hrv.endTime)
    }

    @Test
    fun mapsSleepStagesAndTotals() {
        val record = SleepSessionRecord(
            startTime = Instant.parse("2026-12-19T21:00:00Z"),
            startZoneOffset = UTC,
            endTime = Instant.parse("2026-12-20T05:00:00Z"),
            endZoneOffset = UTC,
            metadata = metadata("hc-sleep-1"),
            stages = listOf(
                SleepSessionRecord.Stage(
                    Instant.parse("2026-12-19T21:00:00Z"),
                    Instant.parse("2026-12-19T21:30:00Z"),
                    SleepSessionRecord.STAGE_TYPE_AWAKE
                ),
                SleepSessionRecord.Stage(
                    Instant.parse("2026-12-19T21:30:00Z"),
                    Instant.parse("2026-12-19T23:30:00Z"),
                    SleepSessionRecord.STAGE_TYPE_LIGHT
                ),
                SleepSessionRecord.Stage(
                    Instant.parse("2026-12-19T23:30:00Z"),
                    Instant.parse("2026-12-20T01:00:00Z"),
                    SleepSessionRecord.STAGE_TYPE_DEEP
                ),
                SleepSessionRecord.Stage(
                    Instant.parse("2026-12-20T01:00:00Z"),
                    Instant.parse("2026-12-20T03:00:00Z"),
                    SleepSessionRecord.STAGE_TYPE_REM
                ),
                SleepSessionRecord.Stage(
                    Instant.parse("2026-12-20T03:00:00Z"),
                    Instant.parse("2026-12-20T04:00:00Z"),
                    SleepSessionRecord.STAGE_TYPE_SLEEPING
                ),
                SleepSessionRecord.Stage(
                    Instant.parse("2026-12-20T04:00:00Z"),
                    Instant.parse("2026-12-20T05:00:00Z"),
                    SleepSessionRecord.STAGE_TYPE_OUT_OF_BED
                )
            )
        )
        val sleep = mapper().mapSleep(record)
        requireNotNull(sleep)
        assertEquals(SourceId.HEALTH_CONNECT, sleep.source)
        assertEquals("hc-sleep-1", sleep.sourceRecordId)
        assertEquals("2026-12-19T21:00:00Z", sleep.startTime)
        assertEquals("2026-12-20T05:00:00Z", sleep.endTime)
        val stages = requireNotNull(sleep.stagesS)
        assertEquals(1800.0, stages.awake, 0.0)
        assertEquals(10800.0, stages.light, 0.0)
        assertEquals(5400.0, stages.deep, 0.0)
        assertEquals(7200.0, stages.rem, 0.0)
        assertNull(sleep.efficiencyPct)
    }

    @Test
    fun sleepWithoutRecognisedStagesHasNoStageBreakdown() {
        val record = SleepSessionRecord(
            startTime = Instant.parse("2026-12-19T22:00:00Z"),
            startZoneOffset = UTC,
            endTime = Instant.parse("2026-12-20T04:00:00Z"),
            endZoneOffset = UTC,
            metadata = metadata("hc-sleep-2"),
            stages = listOf(
                SleepSessionRecord.Stage(
                    Instant.parse("2026-12-19T22:00:00Z"),
                    Instant.parse("2026-12-20T04:00:00Z"),
                    SleepSessionRecord.STAGE_TYPE_UNKNOWN
                )
            )
        )
        assertNull(mapper().mapSleep(record)?.stagesS)
    }

    @Test
    fun mapsStepsAndVo2Max() {
        val stepsRecord = StepsRecord(
            startTime = Instant.parse("2026-12-20T00:00:00Z"),
            startZoneOffset = UTC,
            endTime = Instant.parse("2026-12-20T23:59:00Z"),
            endZoneOffset = UTC,
            count = 8420L,
            metadata = metadata("hc-steps-1")
        )
        val steps = mapper().mapSteps(stepsRecord)
        requireNotNull(steps)
        assertEquals(MetricType.STEPS, steps.type)
        assertEquals(8420.0, steps.value, 0.0)
        assertEquals("2026-12-20T00:00:00Z", steps.startTime)
        assertEquals("2026-12-20T23:59:00Z", steps.endTime)

        val vo2Record = Vo2MaxRecord(
            time = Instant.parse("2026-12-20T07:00:00Z"),
            zoneOffset = UTC,
            metadata = metadata("hc-vo2-1"),
            vo2MillilitersPerMinuteKilogram = 52.4,
            measurementMethod = Vo2MaxRecord.MEASUREMENT_METHOD_HEART_RATE_RATIO
        )
        val vo2 = mapper().mapVo2Max(vo2Record)
        requireNotNull(vo2)
        assertEquals(MetricType.VO2MAX, vo2.type)
        assertEquals(52.4, vo2.value, 0.0)
    }

    @Test
    fun mapsWeightAndBodyFat() {
        val weight = mapper().mapWeight(
            WeightRecord(
                time = Instant.parse("2026-12-20T07:30:00Z"),
                zoneOffset = UTC,
                weight = Mass.kilograms(72.4),
                metadata = metadata("hc-weight-1")
            )
        )
        requireNotNull(weight)
        assertEquals(MetricType.WEIGHT_KG, weight.type)
        assertEquals(72.4, weight.value, 0.0001)

        val fat = mapper().mapBodyFat(
            BodyFatRecord(
                time = Instant.parse("2026-12-20T07:30:00Z"),
                zoneOffset = UTC,
                percentage = Percentage(18.5),
                metadata = metadata("hc-fat-1")
            )
        )
        requireNotNull(fat)
        assertEquals(MetricType.BODY_FAT_PCT, fat.type)
        assertEquals(18.5, fat.value, 0.0)
    }

    @Test
    fun mapsActiveEnergyAndLeavesTotalEnergyUnmapped() {
        val active = mapper().mapActiveEnergy(
            ActiveCaloriesBurnedRecord(
                startTime = Instant.parse("2026-12-20T06:00:00Z"),
                startZoneOffset = UTC,
                endTime = Instant.parse("2026-12-20T07:00:00Z"),
                endZoneOffset = UTC,
                energy = Energy.kilojoules(1250.0),
                metadata = metadata("hc-active-1")
            )
        )
        requireNotNull(active)
        assertEquals(MetricType.ACTIVE_ENERGY_KJ, active.type)
        assertEquals(1250.0, active.value, 0.0001)

        val total = TotalCaloriesBurnedRecord(
            startTime = Instant.parse("2026-12-20T00:00:00Z"),
            startZoneOffset = UTC,
            endTime = Instant.parse("2026-12-20T23:59:00Z"),
            endZoneOffset = UTC,
            energy = Energy.kilojoules(10500.0),
            metadata = metadata("hc-total-1")
        )
        assertTrue(mapper().map(listOf(total)).isEmpty)
    }

    @Test
    fun mapsMixedBatchAndSkipsRecordsWithoutAProviderId() {
        val run = ExerciseSessionRecord(
            startTime = Instant.parse("2026-12-20T06:00:00Z"),
            startZoneOffset = UTC,
            endTime = Instant.parse("2026-12-20T06:30:00Z"),
            endZoneOffset = UTC,
            metadata = metadata("hc-run-2"),
            exerciseType = ExerciseSessionRecord.EXERCISE_TYPE_RUNNING
        )
        val steps = StepsRecord(
            startTime = Instant.parse("2026-12-20T00:00:00Z"),
            startZoneOffset = UTC,
            endTime = Instant.parse("2026-12-20T12:00:00Z"),
            endZoneOffset = UTC,
            count = 3000L,
            metadata = metadata("hc-steps-2")
        )
        val missingId = StepsRecord(
            startTime = Instant.parse("2026-12-20T00:00:00Z"),
            startZoneOffset = UTC,
            endTime = Instant.parse("2026-12-20T12:00:00Z"),
            endZoneOffset = UTC,
            count = 1000L,
            metadata = metadata("")
        )
        val mapped = mapper().map(listOf<Record>(run, steps, missingId))
        assertEquals(1, mapped.workouts.size)
        assertEquals(1, mapped.samples.size)
        assertEquals(2, mapped.total)
        assertEquals("hc-steps-2", mapped.samples.single().sourceRecordId)
    }

    @Test
    fun deletionMatchesWholeRecordsAndHeartRateSampleIds() {
        assertTrue(sourceRecordBelongsTo("hc-hr-1", "hc-hr-1"))
        assertTrue(sourceRecordBelongsTo("hc-hr-1#1766210400000#0", "hc-hr-1"))
        assertTrue(!sourceRecordBelongsTo("hc-hr-10", "hc-hr-1"))
        assertTrue(!sourceRecordBelongsTo("hc-run-1", "hc-hr-1"))
    }
}
