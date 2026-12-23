import Foundation

public enum HealthSleepStage: Equatable, Sendable {
    case inBed
    case awake
    case light
    case deep
    case rem
}

/// One stretch of one sleep stage, from HealthKit or an export.
public struct HealthSleepSegment: Equatable, Sendable {
    public let sourceName: String
    public let start: Date
    public let end: Date
    public let stage: HealthSleepStage

    public init(sourceName: String, start: Date, end: Date, stage: HealthSleepStage) {
        self.sourceName = sourceName
        self.start = start
        self.end = end
        self.stage = stage
    }
}

/// Groups sleep stage samples into one session per source and night. A night belongs to the day it
/// ends on. The id uses the source's name, which HealthKit and an export both carry, so the same
/// night from either path is the same record.
public enum HealthSleepAggregator {
    public static func dayStart(for date: Date, calendar: Calendar = .current) -> Date {
        calendar.startOfDay(for: date)
    }

    public static func recordID(dayStart: Date, sourceName: String) -> String {
        "sleep-\(Int(dayStart.timeIntervalSince1970))-\(sourceName)"
    }

    /// The session made of the given segments, which the caller has grouped by source and day.
    public static func session(
        _ segments: [HealthSleepSegment],
        sourceName: String,
        dayStart: Date
    ) -> HealthSleepRecord? {
        guard let start = segments.map(\.start).min(), let end = segments.map(\.end).max() else {
            return nil
        }
        let stages = stageDurations(segments)
        var efficiency: Double?
        if let stages {
            let total = stages.awakeS + stages.lightS + stages.deepS + stages.remS
            let asleep = stages.lightS + stages.deepS + stages.remS
            if total > 0 {
                efficiency = (asleep / total * 100).rounded()
            }
        }
        return HealthSleepRecord(
            sourceRecordId: recordID(dayStart: dayStart, sourceName: sourceName),
            start: start,
            end: end,
            stages: stages,
            efficiencyPct: efficiency
        )
    }

    private static func stageDurations(_ segments: [HealthSleepSegment]) -> HealthSleepStages? {
        var totals = HealthSleepStages(awakeS: 0, lightS: 0, deepS: 0, remS: 0)
        var hasStage = false
        for segment in segments {
            let duration = max(0, segment.end.timeIntervalSince(segment.start))
            switch segment.stage {
            case .inBed: continue
            case .awake: totals.awakeS += duration
            case .light: totals.lightS += duration
            case .deep: totals.deepS += duration
            case .rem: totals.remS += duration
            }
            hasStage = true
        }
        return hasStage ? totals : nil
    }
}
