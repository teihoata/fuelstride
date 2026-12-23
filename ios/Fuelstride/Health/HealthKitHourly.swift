import Foundation
import HealthKit
import FuelstrideKit

struct HourlyChange {
    let records: [HealthMetricRecord]
    let deletions: [HealthDeletion]
    let anchor: String?
}

private struct AddedSpan: Sendable {
    let start: Date
    let end: Date
}

extension HealthKitSyncSource {
    /// Steps and energy are sent as Apple Health's own hourly totals, which count an iPhone and a
    /// Watch that recorded the same walk once; raw samples would be added together by the server.
    /// Heart rate is sent as each hour's average, as an export import sends it. The anchored query
    /// only says which hours changed.
    func fetchHourlyChanges(
        type: HKQuantityType,
        kind: HealthMetricKind,
        anchor: String?
    ) async throws -> HourlyChange {
        let result: AnchoredResult<AddedSpan> = try await anchoredQuery(type: type, anchor: anchor) { sample in
            AddedSpan(start: sample.startDate, end: sample.endDate)
        }
        // Rows sent raw before hourly totals are still removed when their sample is.
        var deletions = result.deletedIDs.map { HealthDeletion(kind: .sample, sourceRecordId: $0) }
        let hours = HealthHourly.changedHours(
            added: result.items.map { (start: $0.start, end: $0.end) },
            hasDeletions: !result.deletedIDs.isEmpty,
            now: Date()
        )
        guard let first = hours.min(), let last = hours.max() else {
            return HourlyChange(records: [], deletions: deletions, anchor: result.anchor)
        }
        let totals = try await hourlyTotals(type: type, kind: kind, from: first, to: last + 3600)
        var records: [HealthMetricRecord] = []
        for hour in hours.sorted() {
            if let total = totals[hour] {
                records.append(HealthHourly.record(kind, hourStart: hour, value: total))
            } else if !result.deletedIDs.isEmpty {
                let empty = HealthHourly.record(kind, hourStart: hour, value: 0)
                deletions.append(HealthDeletion(kind: .sample, sourceRecordId: empty.sourceRecordId))
            }
        }
        return HourlyChange(records: records, deletions: deletions, anchor: result.anchor)
    }

    private func hourlyTotals(
        type: HKQuantityType,
        kind: HealthMetricKind,
        from: Int,
        to: Int
    ) async throws -> [Int: Double] {
        let start = Date(timeIntervalSince1970: Double(from))
        let end = Date(timeIntervalSince1970: Double(to))
        let unit = HealthKitExtractor.unit(for: kind)
        let isAverage = kind == .heartRate
        return try await withCheckedThrowingContinuation { continuation in
            let query = HKStatisticsCollectionQuery(
                quantityType: type,
                quantitySamplePredicate: HKQuery.predicateForSamples(withStart: start, end: end, options: []),
                options: isAverage ? .discreteAverage : .cumulativeSum,
                anchorDate: Date(timeIntervalSince1970: 0),
                intervalComponents: DateComponents(hour: 1)
            )
            query.initialResultsHandler = { _, collection, error in
                guard let collection else {
                    continuation.resume(
                        throwing: HealthSourceError.queryFailed(error?.localizedDescription ?? "No statistics")
                    )
                    return
                }
                var totals: [Int: Double] = [:]
                collection.enumerateStatistics(from: start, to: end) { statistics, _ in
                    if let value = isAverage ? statistics.averageQuantity() : statistics.sumQuantity() {
                        totals[Int(statistics.startDate.timeIntervalSince1970)] = value.doubleValue(for: unit)
                    }
                }
                continuation.resume(returning: totals)
            }
            healthStore.execute(query)
        }
    }
}
