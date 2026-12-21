import Foundation

/// A small stable hash used for deterministic record IDs and batch keys.
public enum StableHash {
    public static func fnv1a64(_ text: String) -> UInt64 {
        var hash: UInt64 = 0xcbf2_9ce4_8422_2325
        for byte in text.utf8 {
            hash ^= UInt64(byte)
            hash = hash &* 0x0000_0100_0000_01b3
        }
        return hash
    }

    public static func hex(_ value: UInt64) -> String {
        let raw = String(value, radix: 16)
        return String(repeating: "0", count: max(0, 16 - raw.count)) + raw
    }
}

/// Generates deterministic UUID version 7 strings from a timestamp and a seed.
///
/// The same record always maps to the same ID, so retried batches are
/// idempotent even though the server also dedupes by source record.
public enum UUIDv7 {
    public static func make(timestampMilliseconds: Int64, seed: String) -> String {
        let millis = max(0, timestampMilliseconds)
        let first = StableHash.fnv1a64(seed + "|a")
        let second = StableHash.fnv1a64(seed + "|b")
        var bytes = [UInt8](repeating: 0, count: 16)
        for index in 0..<6 {
            let shift = UInt64(40 - index * 8)
            bytes[index] = UInt8((UInt64(millis) >> shift) & 0xff)
        }
        bytes[6] = 0x70 | UInt8((first >> 56) & 0x0f)
        bytes[7] = UInt8((first >> 48) & 0xff)
        bytes[8] = 0x80 | UInt8((first >> 40) & 0x3f)
        bytes[9] = UInt8((first >> 32) & 0xff)
        bytes[10] = UInt8((first >> 24) & 0xff)
        bytes[11] = UInt8((first >> 16) & 0xff)
        bytes[12] = UInt8((second >> 56) & 0xff)
        bytes[13] = UInt8((second >> 48) & 0xff)
        bytes[14] = UInt8((second >> 40) & 0xff)
        bytes[15] = UInt8((second >> 32) & 0xff)
        let hex = bytes.map { byte in
            let raw = String(byte, radix: 16)
            return raw.count == 1 ? "0" + raw : raw
        }.joined()
        let groups = [
            hex.prefix(8),
            hex.dropFirst(8).prefix(4),
            hex.dropFirst(12).prefix(4),
            hex.dropFirst(16).prefix(4),
            hex.dropFirst(20).prefix(12)
        ]
        return groups.map(String.init).joined(separator: "-")
    }

    public static func make(for date: Date, seed: String) -> String {
        let millis = Int64((date.timeIntervalSince1970 * 1000).rounded(.down))
        return make(timestampMilliseconds: millis, seed: seed)
    }
}

/// The explicit health activity to core sport table.
public enum HealthActivityMapping {
    static let sports: [HealthActivity: Sport] = [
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

    public static func sport(for activity: HealthActivity) -> Sport {
        sports[activity] ?? .other
    }
}

/// The core records mapped from one health change batch.
public struct MappedHealthBatch: Equatable, Sendable {
    public var workouts: [Workout]
    public var samples: [MetricSample]
    public var sleep: [SleepSession]
    public var deletions: [IngestDeletion]
    public var dropped: Int

    public init(
        workouts: [Workout] = [],
        samples: [MetricSample] = [],
        sleep: [SleepSession] = [],
        deletions: [IngestDeletion] = [],
        dropped: Int = 0
    ) {
        self.workouts = workouts
        self.samples = samples
        self.sleep = sleep
        self.deletions = deletions
        self.dropped = dropped
    }

    public var recordCount: Int {
        workouts.count + samples.count + sleep.count + deletions.count
    }
}

/// Maps plain health records to the core model, applying unit conversions and
/// keeping source attribution.
public enum HealthMapper {
    /// Kilojoules in one kilocalorie (International Table calorie, 4.184 kJ).
    public static let kilojoulesPerKilocalorie = 4.184

    public static func map(_ batch: HealthChangeBatch, userId: String) -> MappedHealthBatch {
        var result = MappedHealthBatch()
        for record in batch.workouts {
            if let workout = mapWorkout(record, userId: userId) {
                result.workouts.append(workout)
            } else {
                result.dropped += 1
            }
        }
        for record in batch.metrics {
            if let sample = mapMetric(record, userId: userId) {
                result.samples.append(sample)
            } else {
                result.dropped += 1
            }
        }
        for record in batch.sleep {
            if let session = mapSleep(record, userId: userId) {
                result.sleep.append(session)
            } else {
                result.dropped += 1
            }
        }
        for deletion in batch.deletions {
            if let mapped = mapDeletion(deletion) {
                result.deletions.append(mapped)
            } else {
                result.dropped += 1
            }
        }
        return result
    }

    public static func mapWorkout(_ record: HealthWorkoutRecord, userId: String) -> Workout? {
        guard !record.sourceRecordId.isEmpty, record.end >= record.start else {
            return nil
        }
        let seconds = record.durationS ?? record.end.timeIntervalSince(record.start)
        guard seconds.isFinite, seconds >= 0 else {
            return nil
        }
        let avgHr = positive(record.avgHeartRateBpm)
        var maxHr = positive(record.maxHeartRateBpm)
        if let avgHr, let candidate = maxHr, candidate < avgHr {
            maxHr = nil
        }
        let energyKJ = nonNegative(record.activeEnergyKcal).map { $0 * kilojoulesPerKilocalorie }
        let id = UUIDv7.make(for: record.start, seed: "workout|\(record.activity.rawValue)|\(record.sourceRecordId)")
        return Workout(
            id: id,
            userId: userId,
            source: .appleHealth,
            sourceRecordId: record.sourceRecordId,
            originApp: nonEmpty(record.originApp),
            originDevice: nonEmpty(record.originDevice),
            sport: HealthActivityMapping.sport(for: record.activity),
            startTime: isoDateTime(record.start),
            endTime: isoDateTime(record.end),
            durationS: seconds,
            movingS: nil,
            distanceM: nonNegative(record.distanceM),
            elevationGainM: nonNegative(record.elevationGainM),
            energyKJ: energyKJ,
            avgHr: avgHr,
            maxHr: maxHr,
            avgPowerW: nonNegative(record.avgPowerW),
            normPowerW: nil,
            avgCadence: nonNegative(record.avgCadenceRpm),
            hrZoneSeconds: nil,
            rpe: nil,
            load: nil,
            notes: nil
        )
    }

    public static func mapMetric(_ record: HealthMetricRecord, userId: String) -> MetricSample? {
        guard !record.sourceRecordId.isEmpty, record.end >= record.start, record.value.isFinite else {
            return nil
        }
        let converted: (type: MetricType, value: Double)?
        switch record.kind {
        case .steps, .activeEnergyKcal, .restingEnergyKcal:
            converted = convertActivityMetric(kind: record.kind, value: record.value)
        case .restingHeartRate, .heartRate, .hrvSDNN, .vo2Max:
            converted = convertHeartMetric(kind: record.kind, value: record.value)
        case .bodyMassKg, .bodyFatFraction:
            converted = convertBodyMetric(kind: record.kind, value: record.value)
        }
        guard let converted else {
            return nil
        }
        let id = UUIDv7.make(for: record.start, seed: "metric|\(record.kind.rawValue)|\(record.sourceRecordId)")
        return MetricSample(
            id: id,
            userId: userId,
            source: .appleHealth,
            sourceRecordId: record.sourceRecordId,
            type: converted.type,
            value: converted.value,
            startTime: isoDateTime(record.start),
            endTime: isoDateTime(record.end)
        )
    }

    private static func convertActivityMetric(
        kind: HealthMetricKind,
        value: Double
    ) -> (type: MetricType, value: Double)? {
        switch kind {
        case .steps:
            guard value >= 0 else { return nil }
            return (.steps, value)
        case .activeEnergyKcal:
            guard value >= 0 else { return nil }
            return (.activeEnergyKJ, value * kilojoulesPerKilocalorie)
        case .restingEnergyKcal:
            guard value >= 0 else { return nil }
            return (.restingEnergyKJ, value * kilojoulesPerKilocalorie)
        default:
            return nil
        }
    }

    private static func convertHeartMetric(
        kind: HealthMetricKind,
        value: Double
    ) -> (type: MetricType, value: Double)? {
        switch kind {
        case .restingHeartRate:
            guard value > 0 else { return nil }
            return (.restingHr, value)
        case .heartRate:
            guard value > 0 else { return nil }
            return (.heartRateBpm, value)
        case .hrvSDNN:
            guard value > 0 else { return nil }
            return (.hrvSdnnMs, value)
        case .vo2Max:
            guard value > 0 else { return nil }
            return (.vo2max, value)
        default:
            return nil
        }
    }

    private static func convertBodyMetric(
        kind: HealthMetricKind,
        value: Double
    ) -> (type: MetricType, value: Double)? {
        switch kind {
        case .bodyMassKg:
            guard value > 0 else { return nil }
            return (.weightKg, value)
        case .bodyFatFraction:
            guard (0...1).contains(value) else { return nil }
            return (.bodyFatPct, value * 100)
        default:
            return nil
        }
    }

    public static func mapSleep(_ record: HealthSleepRecord, userId: String) -> SleepSession? {
        guard !record.sourceRecordId.isEmpty, record.end >= record.start else {
            return nil
        }
        var stages: SleepStages?
        if let raw = record.stages {
            let values = [raw.awakeS, raw.lightS, raw.deepS, raw.remS]
            guard values.allSatisfy({ $0.isFinite && $0 >= 0 }) else {
                return nil
            }
            stages = SleepStages(awake: raw.awakeS, light: raw.lightS, deep: raw.deepS, rem: raw.remS)
        }
        var efficiency: Double?
        if let rawEfficiency = record.efficiencyPct {
            guard rawEfficiency.isFinite, (0...100).contains(rawEfficiency) else {
                return nil
            }
            efficiency = rawEfficiency
        }
        let id = UUIDv7.make(for: record.start, seed: "sleep|\(record.sourceRecordId)")
        return SleepSession(
            id: id,
            userId: userId,
            source: .appleHealth,
            sourceRecordId: record.sourceRecordId,
            startTime: isoDateTime(record.start),
            endTime: isoDateTime(record.end),
            stagesS: stages,
            efficiencyPct: efficiency
        )
    }

    public static func mapDeletion(_ deletion: HealthDeletion) -> IngestDeletion? {
        guard !deletion.sourceRecordId.isEmpty else {
            return nil
        }
        let kind: IngestRecordKind
        switch deletion.kind {
        case .workout:
            kind = .workout
        case .sample:
            kind = .sample
        case .sleep:
            kind = .sleep
        }
        return IngestDeletion(kind: kind, sourceRecordId: deletion.sourceRecordId)
    }

    static func isoDateTime(_ date: Date) -> String {
        let formatter = ISO8601DateFormatter()
        formatter.formatOptions = [.withInternetDateTime]
        formatter.timeZone = TimeZone(secondsFromGMT: 0)
        return formatter.string(from: date)
    }

    private static func positive(_ value: Double?) -> Double? {
        guard let value, value.isFinite, value > 0 else { return nil }
        return value
    }

    private static func nonNegative(_ value: Double?) -> Double? {
        guard let value, value.isFinite, value >= 0 else { return nil }
        return value
    }

    private static func nonEmpty(_ value: String?) -> String? {
        guard let value, !value.isEmpty else { return nil }
        return value
    }
}
