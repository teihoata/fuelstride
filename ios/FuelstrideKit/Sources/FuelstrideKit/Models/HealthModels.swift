import Foundation

public struct Workout: Codable, Equatable, Sendable {
    public let id: String
    public let userId: String
    public let source: SourceId
    public let sourceRecordId: String
    public let originApp: String?
    public let originDevice: String?
    public let sport: Sport
    public let startTime: String
    public let endTime: String
    public let durationS: Double
    public let movingS: Double?
    public let distanceM: Double?
    public let elevationGainM: Double?
    public let energyKJ: Double?
    public let avgHr: Double?
    public let maxHr: Double?
    public let avgPowerW: Double?
    public let normPowerW: Double?
    public let avgCadence: Double?
    public let hrZoneSeconds: [Double]?
    public let rpe: Int?
    public let load: Double?
    public let notes: String?

    enum CodingKeys: String, CodingKey, CaseIterable, StrictCodingKey {
        case id, userId, source, sourceRecordId, originApp, originDevice
        case sport, startTime, endTime, durationS, movingS, distanceM
        case elevationGainM, energyKJ, avgHr, maxHr, avgPowerW, normPowerW
        case avgCadence, hrZoneSeconds, rpe, load, notes
    }
}

public struct MetricSample: Codable, Equatable, Sendable {
    public let id: String
    public let userId: String
    public let source: SourceId
    public let sourceRecordId: String
    public let type: MetricType
    public let value: Double
    public let startTime: String
    public let endTime: String

    enum CodingKeys: String, CodingKey, CaseIterable, StrictCodingKey {
        case id, userId, source, sourceRecordId, type, value, startTime, endTime
    }
}

public struct SleepStages: Codable, Equatable, Sendable {
    public let awake: Double
    public let light: Double
    public let deep: Double
    public let rem: Double

    enum CodingKeys: String, CodingKey, CaseIterable, StrictCodingKey {
        case awake, light, deep, rem
    }
}

public struct SleepSession: Codable, Equatable, Sendable {
    public let id: String
    public let userId: String
    public let source: SourceId
    public let sourceRecordId: String
    public let startTime: String
    public let endTime: String
    public let stagesS: SleepStages?
    public let efficiencyPct: Double?

    enum CodingKeys: String, CodingKey, CaseIterable, StrictCodingKey {
        case id, userId, source, sourceRecordId, startTime, endTime
        case stagesS, efficiencyPct
    }
}

public struct ReadinessDriver: Codable, Equatable, Sendable {
    public let key: ReadinessDriverKey
    public let contribution: Double

    enum CodingKeys: String, CodingKey, CaseIterable, StrictCodingKey {
        case key, contribution
    }
}

public enum Readiness: Codable, Equatable, Sendable {
    case insufficientData
    case ok(score: Int, drivers: [ReadinessDriver])

    public init(from decoder: Decoder) throws {
        let container = try decoder.container(keyedBy: DynamicCodingKey.self)
        let statusKey = DynamicCodingKey("status")
        let status = try container.decode(String.self, forKey: statusKey)
        let keys = Set(container.allKeys.map(\.stringValue))
        switch status {
        case "insufficient_data":
            try Self.rejectExtraKeys(keys, allowed: ["status"], path: decoder.codingPath)
            self = .insufficientData
        case "ok":
            try Self.rejectExtraKeys(keys, allowed: ["status", "score", "drivers"], path: decoder.codingPath)
            let score = try container.decode(Int.self, forKey: DynamicCodingKey("score"))
            let drivers = try container.decode([ReadinessDriver].self, forKey: DynamicCodingKey("drivers"))
            self = .ok(score: score, drivers: drivers)
        default:
            throw DecodingError.dataCorruptedError(
                forKey: statusKey,
                in: container,
                debugDescription: "Unknown readiness status '\(status)'"
            )
        }
    }

    public func encode(to encoder: Encoder) throws {
        var container = encoder.container(keyedBy: DynamicCodingKey.self)
        switch self {
        case .insufficientData:
            try container.encode("insufficient_data", forKey: DynamicCodingKey("status"))
        case .ok(let score, let drivers):
            try container.encode("ok", forKey: DynamicCodingKey("status"))
            try container.encode(score, forKey: DynamicCodingKey("score"))
            try container.encode(drivers, forKey: DynamicCodingKey("drivers"))
        }
    }

    private static func rejectExtraKeys(_ keys: Set<String>, allowed: Set<String>, path: [CodingKey]) throws {
        if let extra = keys.subtracting(allowed).sorted().first {
            throw DecodingError.dataCorrupted(
                DecodingError.Context(
                    codingPath: path,
                    debugDescription: "Unexpected field '\(extra)'"
                )
            )
        }
    }
}

public struct DailySummary: Codable, Equatable, Sendable {
    public let date: String
    public let sleepS: Double?
    public let restingHr: Double?
    public let hrvMs: Double?
    public let steps: Int?
    public let activeEnergyKJ: Double?
    public let weightKg: Double?
    public let load: Double
    public let readiness: Readiness?

    enum CodingKeys: String, CodingKey, CaseIterable, StrictCodingKey {
        case date, sleepS, restingHr, hrvMs, steps, activeEnergyKJ, weightKg, load, readiness
    }
}
