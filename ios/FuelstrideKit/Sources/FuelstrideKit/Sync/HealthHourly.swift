import Foundation

/// Steps and energy (and, for an export import, heart rate) are sent as one value an hour.
///
/// The record id depends only on the metric and the hour, so an export import and the HealthKit
/// sync write the same row and the second one replaces the first instead of adding to it.
public enum HealthHourly {
    /// Metrics that add up over time, so overlapping samples from two devices must not all count.
    public static func isCumulative(_ kind: HealthMetricKind) -> Bool {
        kind == .steps || kind == .activeEnergyKcal || kind == .restingEnergyKcal
    }

    /// The hours to total again after a change: those the new samples touch, and, because a
    /// deleted sample no longer says when it was, the last fortnight when anything was deleted.
    public static func changedHours(
        added: [(start: Date, end: Date)],
        hasDeletions: Bool,
        now: Date
    ) -> Set<Int> {
        var hours: Set<Int> = []
        for sample in added {
            let first = hourStart(sample.start.timeIntervalSince1970)
            // A sample ending on the hour belongs to the hour before. None really lasts a day.
            let lastInstant = max(sample.start, min(sample.end, sample.start.addingTimeInterval(86_400)) - 1)
            hours.formUnion(stride(from: first, through: hourStart(lastInstant.timeIntervalSince1970), by: 3600))
        }
        if hasDeletions {
            let last = hourStart(now.timeIntervalSince1970)
            hours.formUnion(stride(from: last - 14 * 86_400, through: last, by: 3600))
        }
        return hours
    }

    public static func hourStart(_ epoch: Double) -> Int {
        Int((epoch / 3600).rounded(.down)) * 3600
    }

    public static func record(_ kind: HealthMetricKind, hourStart: Int, value: Double) -> HealthMetricRecord {
        HealthMetricRecord(
            sourceRecordId: "hour-\(kind.rawValue)-\(hourStart)",
            kind: kind,
            value: (value * 100).rounded() / 100,
            start: Date(timeIntervalSince1970: Double(hourStart)),
            end: Date(timeIntervalSince1970: Double(hourStart + 3600))
        )
    }
}
