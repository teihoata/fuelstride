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

    private enum CodingKeys: String, CodingKey {
        case status, score, drivers
    }

    public init(from decoder: Decoder) throws {
        let container = try decoder.container(keyedBy: CodingKeys.self)
        let status = try container.decode(String.self, forKey: .status)
        switch status {
        case "insufficient_data":
            let unexpected = container.allKeys.filter { $0 != .status }
            if let first = unexpected.first {
                throw DecodingError.dataCorrupted(
                    DecodingError.Context(
                        codingPath: decoder.codingPath + [first],
                        debugDescription: "Unexpected field '\(first.stringValue)' for insufficient_data"
                    )
                )
            }
            self = .insufficientData
        case "ok":
            let unexpected = container.allKeys.filter { $0 != .status && $0 != .score && $0 != .drivers }
            if let first = unexpected.first {
                throw DecodingError.dataCorrupted(
                    DecodingError.Context(
                        codingPath: decoder.codingPath + [first],
                        debugDescription: "Unexpected field '\(first.stringValue)'"
                    )
                )
            }
            let score = try container.decode(Int.self, forKey: .score)
            let drivers = try container.decode([ReadinessDriver].self, forKey: .drivers)
            self = .ok(score: score, drivers: drivers)
        default:
            throw DecodingError.dataCorruptedError(
                forKey: .status,
                in: container,
                debugDescription: "Unknown readiness status '\(status)'"
            )
        }
    }

    public func encode(to encoder: Encoder) throws {
        var container = encoder.container(keyedBy: CodingKeys.self)
        switch self {
        case .insufficientData:
            try container.encode("insufficient_data", forKey: .status)
        case .ok(let score, let drivers):
            try container.encode("ok", forKey: .status)
            try container.encode(score, forKey: .score)
            try container.encode(drivers, forKey: .drivers)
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
