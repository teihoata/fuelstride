import Foundation

/// Steps and energy (and, for an export import, heart rate) are sent as one value an hour.
///
/// The record id depends only on the metric and the hour, so an export import and the HealthKit
/// sync write the same row and the second one replaces the first instead of adding to it.
public enum HealthHourly {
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
