import Foundation

public enum IngestRecordKind: String, Codable, CaseIterable, Sendable {
    case workout
    case sample
    case sleep
}

public struct IngestDeletion: Codable, Equatable, Sendable {
    public let kind: IngestRecordKind
    public let sourceRecordId: String

    public init(kind: IngestRecordKind, sourceRecordId: String) {
        self.kind = kind
        self.sourceRecordId = sourceRecordId
    }

    enum CodingKeys: String, CodingKey, CaseIterable, StrictCodingKey {
        case kind, sourceRecordId
    }
}

public struct IngestBatchBody: Codable, Equatable, Sendable {
    public let workouts: [Workout]?
    public let samples: [MetricSample]?
    public let sleep: [SleepSession]?
    public let deletions: [IngestDeletion]?

    public init(
        workouts: [Workout]? = nil,
        samples: [MetricSample]? = nil,
        sleep: [SleepSession]? = nil,
        deletions: [IngestDeletion]? = nil
    ) {
        self.workouts = workouts
        self.samples = samples
        self.sleep = sleep
        self.deletions = deletions
    }

    enum CodingKeys: String, CodingKey, CaseIterable, StrictCodingKey {
        case workouts, samples, sleep, deletions
    }
}

public struct IngestBatchResponse: Codable, Equatable, Sendable {
    public let workouts: Int
    public let samples: Int
    public let sleep: Int

    enum CodingKeys: String, CodingKey, CaseIterable, StrictCodingKey {
        case workouts, samples, sleep
    }
}

public struct ImportFileBody: Codable, Equatable, Sendable {
    public let filename: String
    public let format: ImportFormat
    public let contentBase64: String

    public init(filename: String, format: ImportFormat, contentBase64: String) {
        self.filename = filename
        self.format = format
        self.contentBase64 = contentBase64
    }

    enum CodingKeys: String, CodingKey, CaseIterable, StrictCodingKey {
        case filename, format, contentBase64
    }
}

public struct DailyResponse: Codable, Equatable, Sendable {
    public let from: String
    public let to: String
    public let days: [DailySummary]

    enum CodingKeys: String, CodingKey, CaseIterable, StrictCodingKey {
        case from, to, days
    }
}

public struct FitnessTrendDay: Codable, Equatable, Sendable {
    public let date: String
    public let fitness: Double
    public let fatigue: Double
    public let form: Double

    enum CodingKeys: String, CodingKey, CaseIterable, StrictCodingKey {
        case date, fitness, fatigue, form
    }
}

public struct FitnessTrendResponse: Codable, Equatable, Sendable {
    public let from: String
    public let to: String
    public let days: [FitnessTrendDay]

    enum CodingKeys: String, CodingKey, CaseIterable, StrictCodingKey {
        case from, to, days
    }
}

public struct TrainingInsightWeek: Codable, Equatable, Sendable {
    public let weekStart: String
    public let load: Double
    public let plannedLoad: Double?

    enum CodingKeys: String, CodingKey, CaseIterable, StrictCodingKey {
        case weekStart, load, plannedLoad
    }
}

public struct TrainingInsightsResponse: Codable, Equatable, Sendable {
    public let generatedAt: String
    public let averageWeeklyLoad: Double
    public let weeks: [TrainingInsightWeek]

    enum CodingKeys: String, CodingKey, CaseIterable, StrictCodingKey {
        case generatedAt, averageWeeklyLoad, weeks
    }
}
