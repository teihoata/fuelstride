import Foundation

/// How much access the person has granted the health store.
public enum HealthAuthorizationState: String, Equatable, Sendable {
    case unavailable
    /// HealthKit refused this copy of the app, so no permission can ever be asked.
    case notAllowedForApp
    case notDetermined
    case denied
    case authorized
}

/// Errors a health source can report while reading records.
public enum HealthSourceError: Error, Equatable, Sendable {
    case unavailable
    case unauthorized
    /// This copy of the app has no HealthKit entitlement, as in LiveContainer.
    case notAllowedForApp
    case queryFailed(String)
}

extension HealthSourceError {
    /// The error to report for one HealthKit's authorisation request failed with. Read access
    /// refused by the person is not an error, so `errorAuthorizationDenied` (4) here means the app
    /// itself may not use HealthKit.
    public static func fromHealthKit(domain: String, code: Int, description: String) -> HealthSourceError {
        domain == "com.apple.healthkit" && code == 4 ? .notAllowedForApp : .queryFailed(description)
    }
}

/// A health source that supplies incremental sync batches, extending the
/// `HealthSource` permission boundary used by onboarding.
///
/// `cursor` is an opaque value persisted by the sync engine. A source returns
/// only records and deletions that changed after that cursor, together with
/// the cursor to use on the next read.
public protocol HealthSyncSource: HealthSource {
    func authorizationState() async -> HealthAuthorizationState
    func fetchChanges(cursor: String?) async throws -> HealthChangeBatch
    func requestReadAuthorization() async throws
}

/// One incremental read from a health source.
public struct HealthChangeBatch: Equatable, Sendable {
    public var workouts: [HealthWorkoutRecord]
    public var metrics: [HealthMetricRecord]
    public var sleep: [HealthSleepRecord]
    public var deletions: [HealthDeletion]
    public var nextCursor: String?

    public init(
        workouts: [HealthWorkoutRecord] = [],
        metrics: [HealthMetricRecord] = [],
        sleep: [HealthSleepRecord] = [],
        deletions: [HealthDeletion] = [],
        nextCursor: String? = nil
    ) {
        self.workouts = workouts
        self.metrics = metrics
        self.sleep = sleep
        self.deletions = deletions
        self.nextCursor = nextCursor
    }

    /// Every record and deletion in the batch.
    public var recordCount: Int {
        workouts.count + metrics.count + sleep.count + deletions.count
    }
}

/// Workout activities as the health store names them.
public enum HealthActivity: String, CaseIterable, Equatable, Sendable {
    case running
    case walking
    case hiking
    case cycling
    case swimming
    case openWaterSwimming
    case rowing
    case strengthTraining
    case functionalStrengthTraining
    case hiit
    case yoga
    case pilates
    case crossTraining
    case crossCountrySkiing
    case downhillSkiing
    case snowboarding
    case paddling
    case surfing
    case tennis
    case basketball
    case soccer
    case football
    case rugby
    case other
}

/// A workout read from a health store. Distances are metres, energy is
/// kilocalories as the store reports it, and heart rate is beats per minute.
public struct HealthWorkoutRecord: Equatable, Sendable {
    public var sourceRecordId: String
    public var activity: HealthActivity
    public var start: Date
    public var end: Date
    public var durationS: Double?
    public var distanceM: Double?
    public var elevationGainM: Double?
    public var activeEnergyKcal: Double?
    public var avgHeartRateBpm: Double?
    public var maxHeartRateBpm: Double?
    public var avgPowerW: Double?
    public var avgCadenceRpm: Double?
    public var originApp: String?
    public var originDevice: String?

    public init(
        sourceRecordId: String,
        activity: HealthActivity,
        start: Date,
        end: Date,
        durationS: Double? = nil,
        distanceM: Double? = nil,
        elevationGainM: Double? = nil,
        activeEnergyKcal: Double? = nil,
        avgHeartRateBpm: Double? = nil,
        maxHeartRateBpm: Double? = nil,
        avgPowerW: Double? = nil,
        avgCadenceRpm: Double? = nil,
        originApp: String? = nil,
        originDevice: String? = nil
    ) {
        self.sourceRecordId = sourceRecordId
        self.activity = activity
        self.start = start
        self.end = end
        self.durationS = durationS
        self.distanceM = distanceM
        self.elevationGainM = elevationGainM
        self.activeEnergyKcal = activeEnergyKcal
        self.avgHeartRateBpm = avgHeartRateBpm
        self.maxHeartRateBpm = maxHeartRateBpm
        self.avgPowerW = avgPowerW
        self.avgCadenceRpm = avgCadenceRpm
        self.originApp = originApp
        self.originDevice = originDevice
    }
}

/// The health metrics the app reads, in the units the health store reports.
public enum HealthMetricKind: String, CaseIterable, Equatable, Sendable {
    case steps
    case activeEnergyKcal
    case restingEnergyKcal
    case restingHeartRate
    case heartRate
    case hrvSDNN
    case vo2Max
    case bodyMassKg
    case bodyFatFraction
}

/// One metric sample from a health store.
public struct HealthMetricRecord: Equatable, Sendable {
    public var sourceRecordId: String
    public var kind: HealthMetricKind
    public var value: Double
    public var start: Date
    public var end: Date

    public init(
        sourceRecordId: String,
        kind: HealthMetricKind,
        value: Double,
        start: Date,
        end: Date
    ) {
        self.sourceRecordId = sourceRecordId
        self.kind = kind
        self.value = value
        self.start = start
        self.end = end
    }
}

/// Stage durations for one sleep session, in seconds.
public struct HealthSleepStages: Equatable, Sendable {
    public var awakeS: Double
    public var lightS: Double
    public var deepS: Double
    public var remS: Double

    public init(awakeS: Double, lightS: Double, deepS: Double, remS: Double) {
        self.awakeS = awakeS
        self.lightS = lightS
        self.deepS = deepS
        self.remS = remS
    }
}

/// One sleep session from a health store.
public struct HealthSleepRecord: Equatable, Sendable {
    public var sourceRecordId: String
    public var start: Date
    public var end: Date
    public var stages: HealthSleepStages?
    public var efficiencyPct: Double?

    public init(
        sourceRecordId: String,
        start: Date,
        end: Date,
        stages: HealthSleepStages? = nil,
        efficiencyPct: Double? = nil
    ) {
        self.sourceRecordId = sourceRecordId
        self.start = start
        self.end = end
        self.stages = stages
        self.efficiencyPct = efficiencyPct
    }
}

/// A record removed from the health store since the last read.
public struct HealthDeletion: Equatable, Sendable {
    public enum Kind: String, Equatable, Sendable {
        case workout
        case sample
        case sleep
    }

    public var kind: Kind
    public var sourceRecordId: String

    public init(kind: Kind, sourceRecordId: String) {
        self.kind = kind
        self.sourceRecordId = sourceRecordId
    }
}
