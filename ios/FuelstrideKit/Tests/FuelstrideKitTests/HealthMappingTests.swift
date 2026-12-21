import Foundation
import Testing
@testable import FuelstrideKit

@Suite struct HealthMappingTests {
    private let userId = "01936c8e-1c2a-7000-8000-000000000001"
    private let start = Date(timeIntervalSince1970: 1_797_765_600)
    private let end = Date(timeIntervalSince1970: 1_797_768_600)

    @Test func activityTableMapsEveryActivity() {
        let expected: [HealthActivity: Sport] = [
            .running: .run,
            .walking: .walk,
            .hiking: .hike,
            .cycling: .ride,
            .swimming: .swim,
            .openWaterSwimming: .openWaterSwim,
            .rowing: .row,
            .strengthTraining: .strength,
            .functionalStrengthTraining: .strength,
            .hiit: .hiit,
            .yoga: .yoga,
            .pilates: .pilates,
            .crossTraining: .other,
            .crossCountrySkiing: .ski,
            .downhillSkiing: .ski,
            .snowboarding: .ski,
            .paddling: .paddle,
            .surfing: .other,
            .tennis: .other,
            .basketball: .teamSport,
            .soccer: .teamSport,
            .football: .teamSport,
            .rugby: .teamSport,
            .other: .other
        ]
        #expect(Set(expected.keys) == Set(HealthActivity.allCases))
        for activity in HealthActivity.allCases {
            #expect(HealthActivityMapping.sport(for: activity) == expected[activity])
        }
    }

    @Test func mapsWorkoutWithUnitsAttributionAndDeterministicID() throws {
        let record = HealthWorkoutRecord(
            sourceRecordId: "hk-workout-1",
            activity: .running,
            start: start,
            end: end,
            durationS: 3060,
            distanceM: 10_240,
            elevationGainM: 92,
            activeEnergyKcal: 500,
            avgHeartRateBpm: 145,
            maxHeartRateBpm: 176,
            avgPowerW: 248,
            avgCadenceRpm: 174,
            originApp: "Apple Watch",
            originDevice: "Apple Watch Series 9"
        )
        let workout = try #require(HealthMapper.mapWorkout(record, userId: userId))
        #expect(workout.userId == userId)
        #expect(workout.source == .appleHealth)
        #expect(workout.sourceRecordId == "hk-workout-1")
        #expect(workout.originApp == "Apple Watch")
        #expect(workout.originDevice == "Apple Watch Series 9")
        #expect(workout.sport == .run)
        #expect(workout.startTime == "2026-12-20T11:20:00Z")
        #expect(workout.endTime == "2026-12-20T12:10:00Z")
        #expect(workout.durationS == 3060)
        #expect(workout.distanceM == 10_240)
        #expect(workout.elevationGainM == 92)
        #expect(abs((workout.energyKJ ?? 0) - 2092) < 0.001)
        #expect(workout.avgHr == 145)
        #expect(workout.maxHr == 176)
        #expect(workout.avgPowerW == 248)
        #expect(workout.avgCadence == 174)
        #expect(workout.id == HealthMapper.mapWorkout(record, userId: userId)?.id)
        #expect(isUUIDv7(workout.id))
    }

    @Test func workoutMappingDropsInvalidFieldsAndRejectsBadRecords() throws {
        let record = HealthWorkoutRecord(
            sourceRecordId: "hk-workout-2",
            activity: .hiking,
            start: start,
            end: end,
            activeEnergyKcal: -10,
            avgHeartRateBpm: 180,
            maxHeartRateBpm: 170,
            avgPowerW: .nan,
            originApp: ""
        )
        let workout = try #require(HealthMapper.mapWorkout(record, userId: userId))
        #expect(workout.durationS == 3000)
        #expect(workout.energyKJ == nil)
        #expect(workout.avgHr == 180)
        #expect(workout.maxHr == nil)
        #expect(workout.avgPowerW == nil)
        #expect(workout.originApp == nil)

        let backwards = HealthWorkoutRecord(
            sourceRecordId: "hk-workout-3",
            activity: .walking,
            start: end,
            end: start
        )
        #expect(HealthMapper.mapWorkout(backwards, userId: userId) == nil)
        let blankId = HealthWorkoutRecord(
            sourceRecordId: "",
            activity: .walking,
            start: start,
            end: end
        )
        #expect(HealthMapper.mapWorkout(blankId, userId: userId) == nil)
    }

    private struct MetricExpectation {
        let kind: HealthMetricKind
        let input: Double
        let type: MetricType
        let expected: Double
    }

    @Test func mapsEveryMetricKindWithCoreUnits() throws {
        let cases: [MetricExpectation] = [
            MetricExpectation(kind: .steps, input: 8_420, type: .steps, expected: 8_420),
            MetricExpectation(kind: .activeEnergyKcal, input: 100, type: .activeEnergyKJ, expected: 418.4),
            MetricExpectation(kind: .restingEnergyKcal, input: 70, type: .restingEnergyKJ, expected: 292.88),
            MetricExpectation(kind: .restingHeartRate, input: 52, type: .restingHr, expected: 52),
            MetricExpectation(kind: .heartRate, input: 130, type: .heartRateBpm, expected: 130),
            MetricExpectation(kind: .hrvSDNN, input: 68.5, type: .hrvSdnnMs, expected: 68.5),
            MetricExpectation(kind: .vo2Max, input: 48.2, type: .vo2max, expected: 48.2),
            MetricExpectation(kind: .bodyMassKg, input: 71.4, type: .weightKg, expected: 71.4),
            MetricExpectation(kind: .bodyFatFraction, input: 0.185, type: .bodyFatPct, expected: 18.5)
        ]
        #expect(Set(cases.map(\.kind)) == Set(HealthMetricKind.allCases))
        for (index, entry) in cases.enumerated() {
            let record = HealthMetricRecord(
                sourceRecordId: "hk-metric-\(index)",
                kind: entry.kind,
                value: entry.input,
                start: start,
                end: end
            )
            let sample = try #require(HealthMapper.mapMetric(record, userId: userId))
            #expect(sample.type == entry.type)
            #expect(abs(sample.value - entry.expected) < 0.001)
            #expect(sample.source == .appleHealth)
            #expect(sample.startTime == "2026-12-20T11:20:00Z")
            #expect(sample.endTime == "2026-12-20T12:10:00Z")
            #expect(isUUIDv7(sample.id))
        }
    }

    @Test func metricMappingRejectsInvalidValues() {
        let invalid: [(HealthMetricKind, Double)] = [
            (.steps, -1),
            (.activeEnergyKcal, -1),
            (.restingEnergyKcal, .infinity),
            (.restingHeartRate, 0),
            (.heartRate, -5),
            (.hrvSDNN, 0),
            (.vo2Max, -2),
            (.bodyMassKg, 0),
            (.bodyFatFraction, 1.2)
        ]
        for (kind, value) in invalid {
            let record = HealthMetricRecord(
                sourceRecordId: "hk-invalid",
                kind: kind,
                value: value,
                start: start,
                end: end
            )
            #expect(HealthMapper.mapMetric(record, userId: userId) == nil)
        }
        let backwards = HealthMetricRecord(
            sourceRecordId: "hk-invalid",
            kind: .steps,
            value: 10,
            start: end,
            end: start
        )
        #expect(HealthMapper.mapMetric(backwards, userId: userId) == nil)
    }

    @Test func mapsSleepSessionsAndStages() throws {
        let record = HealthSleepRecord(
            sourceRecordId: "hk-sleep-1",
            start: start,
            end: end,
            stages: HealthSleepStages(awakeS: 1800, lightS: 12_600, deepS: 7200, remS: 7200),
            efficiencyPct: 92
        )
        let sleep = try #require(HealthMapper.mapSleep(record, userId: userId))
        #expect(sleep.source == .appleHealth)
        #expect(sleep.startTime == "2026-12-20T11:20:00Z")
        #expect(sleep.endTime == "2026-12-20T12:10:00Z")
        #expect(sleep.stagesS == SleepStages(awake: 1800, light: 12_600, deep: 7200, rem: 7200))
        #expect(sleep.efficiencyPct == 92)
        #expect(isUUIDv7(sleep.id))

        let minimal = HealthSleepRecord(sourceRecordId: "hk-sleep-2", start: start, end: end)
        let mappedMinimal = try #require(HealthMapper.mapSleep(minimal, userId: userId))
        #expect(mappedMinimal.stagesS == nil)
        #expect(mappedMinimal.efficiencyPct == nil)

        let badStages = HealthSleepRecord(
            sourceRecordId: "hk-sleep-3",
            start: start,
            end: end,
            stages: HealthSleepStages(awakeS: -1, lightS: 0, deepS: 0, remS: 0)
        )
        #expect(HealthMapper.mapSleep(badStages, userId: userId) == nil)
        let badEfficiency = HealthSleepRecord(
            sourceRecordId: "hk-sleep-4",
            start: start,
            end: end,
            efficiencyPct: 101
        )
        #expect(HealthMapper.mapSleep(badEfficiency, userId: userId) == nil)
        let backwards = HealthSleepRecord(sourceRecordId: "hk-sleep-5", start: end, end: start)
        #expect(HealthMapper.mapSleep(backwards, userId: userId) == nil)
    }

    @Test func mapsDeletionsAndWholeBatch() throws {
        let workout = HealthWorkoutRecord(
            sourceRecordId: "hk-workout-9",
            activity: .cycling,
            start: start,
            end: end
        )
        let invalidMetric = HealthMetricRecord(
            sourceRecordId: "hk-bad",
            kind: .bodyMassKg,
            value: 0,
            start: start,
            end: end
        )
        let batch = HealthChangeBatch(
            workouts: [workout],
            metrics: [invalidMetric],
            sleep: [],
            deletions: [
                HealthDeletion(kind: .workout, sourceRecordId: "hk-old-workout"),
                HealthDeletion(kind: .sample, sourceRecordId: "hk-old-sample"),
                HealthDeletion(kind: .sleep, sourceRecordId: "hk-old-sleep"),
                HealthDeletion(kind: .sample, sourceRecordId: "")
            ],
            nextCursor: "cursor-9"
        )
        let mapped = HealthMapper.map(batch, userId: userId)
        #expect(mapped.workouts.count == 1)
        #expect(mapped.samples.isEmpty)
        #expect(mapped.sleep.isEmpty)
        #expect(mapped.deletions.map(\.kind) == [.workout, .sample, .sleep])
        #expect(mapped.deletions.map(\.sourceRecordId) == ["hk-old-workout", "hk-old-sample", "hk-old-sleep"])
        #expect(mapped.dropped == 2)
        #expect(mapped.recordCount == 4)
    }

    @Test func uuidV7IsDeterministicAndWellFormed() {
        let timestamp: Int64 = 1_797_765_600_000
        let first = UUIDv7.make(timestampMilliseconds: timestamp, seed: "workout|run|1")
        let second = UUIDv7.make(timestampMilliseconds: timestamp, seed: "workout|run|1")
        let other = UUIDv7.make(timestampMilliseconds: timestamp, seed: "workout|run|2")
        #expect(first == second)
        #expect(first != other)
        #expect(isUUIDv7(first))
        let prefix = String(first.prefix(8))
        #expect(prefix == "01a2932e")
    }

    @Test func stableHashIsDeterministic() {
        #expect(StableHash.hex(StableHash.fnv1a64("fuelstride")) == "0cb7021822f085b0")
        #expect(StableHash.hex(StableHash.fnv1a64("fuelstride")) == StableHash.hex(StableHash.fnv1a64("fuelstride")))
    }

    private func isUUIDv7(_ value: String) -> Bool {
        let parts = value.lowercased().split(separator: "-", omittingEmptySubsequences: false)
        guard parts.map(\.count) == [8, 4, 4, 4, 12],
              let version = parts[2].first,
              let variant = parts[3].first else {
            return false
        }
        let hex = CharacterSet(charactersIn: "0123456789abcdef")
        return value.lowercased().unicodeScalars.allSatisfy { hex.contains($0) || $0 == "-" }
            && version == "7"
            && ["8", "9", "a", "b"].contains(String(variant))
    }
}
