import Foundation
import HealthKit
import FuelstrideKit

/// One sleep analysis sample from HealthKit.
struct HealthKitSleepSample: Equatable {
    let sourceRecordId: String
    let sourceName: String
    let start: Date
    let end: Date
    let stage: HealthSleepStage
}

/// Where a sleep sample belongs, persisted in the sync cursor so deletions can
/// rebuild the right night.
struct HealthKitSleepContext: Codable, Equatable {
    let sourceName: String
    let dayStart: Double
}

struct HealthKitSleepDayKey: Hashable {
    let sourceName: String
    let dayStart: Double
}

/// Groups HealthKit sleep samples into one session per source and night, the same way an export
/// import does.
enum HealthKitSleepAggregator {
    static func session(
        samples: [HealthKitSleepSample],
        sourceName: String,
        dayStart: Date
    ) -> HealthSleepRecord? {
        let segments = samples
            .filter { $0.sourceName == sourceName && HealthSleepAggregator.dayStart(for: $0.end) == dayStart }
            .map { HealthSleepSegment(sourceName: $0.sourceName, start: $0.start, end: $0.end, stage: $0.stage) }
        return HealthSleepAggregator.session(segments, sourceName: sourceName, dayStart: dayStart)
    }
}

struct SleepChange {
    let records: [HealthSleepRecord]
    let deletions: [HealthDeletion]
    let anchor: String?
    let contexts: [String: HealthKitSleepContext]
}

private struct SleepRebuild {
    let records: [HealthSleepRecord]
    let deletions: [HealthDeletion]
    let contexts: [String: HealthKitSleepContext]
}

private typealias SleepContinuation = CheckedContinuation<[HealthKitSleepSample], Error>

extension HealthKitSyncSource {
    func fetchSleepChanges(
        anchor: String?,
        contexts: [String: HealthKitSleepContext]
    ) async throws -> SleepChange {
        let result: AnchoredResult<HealthKitSleepSample> = try await anchoredQuery(
            type: HKCategoryType(.sleepAnalysis),
            anchor: anchor
        ) { sample in
            HealthKitExtractor.sleepSample(from: sample)
        }
        let rebuilt = try await rebuildSleep(
            added: result.items,
            deletedIDs: result.deletedIDs,
            contexts: contexts
        )
        return SleepChange(
            records: rebuilt.records,
            deletions: rebuilt.deletions,
            anchor: result.anchor,
            contexts: rebuilt.contexts
        )
    }

    private func rebuildSleep(
        added: [HealthKitSleepSample],
        deletedIDs: [String],
        contexts: [String: HealthKitSleepContext]
    ) async throws -> SleepRebuild {
        guard !added.isEmpty || !deletedIDs.isEmpty else {
            return SleepRebuild(records: [], deletions: [], contexts: contexts)
        }
        var updated = contexts
        var affected = Set<HealthKitSleepDayKey>()
        var deletedDays = Set<HealthKitSleepDayKey>()
        affected.formUnion(registerAddedSamples(added, in: &updated))
        for id in deletedIDs {
            guard let context = updated.removeValue(forKey: id) else { continue }
            let key = HealthKitSleepDayKey(
                sourceName: context.sourceName,
                dayStart: context.dayStart
            )
            affected.insert(key)
            deletedDays.insert(key)
        }
        var recordsByID: [String: HealthSleepRecord] = [:]
        var deletionsByID: [String: HealthDeletion] = [:]
        for key in affected {
            let day = Date(timeIntervalSince1970: key.dayStart)
            let samples = try await querySleepSamples(
                from: day.addingTimeInterval(-14 * 3600),
                to: day.addingTimeInterval(16 * 3600)
            )
            if let record = HealthKitSleepAggregator.session(
                samples: samples,
                sourceName: key.sourceName,
                dayStart: day
            ) {
                recordsByID[record.sourceRecordId] = record
                for sample in samples where sample.sourceName == key.sourceName
                    && HealthSleepAggregator.dayStart(for: sample.end) == day {
                    updated[sample.sourceRecordId] = HealthKitSleepContext(
                        sourceName: key.sourceName,
                        dayStart: key.dayStart
                    )
                }
            } else if deletedDays.contains(key) {
                let id = HealthSleepAggregator.recordID(
                    dayStart: day,
                    sourceName: key.sourceName
                )
                deletionsByID[id] = HealthDeletion(kind: .sleep, sourceRecordId: id)
            }
        }
        return SleepRebuild(
            records: recordsByID.values.sorted { $0.sourceRecordId < $1.sourceRecordId },
            deletions: deletionsByID.values.sorted { $0.sourceRecordId < $1.sourceRecordId },
            contexts: updated
        )
    }

    private func registerAddedSamples(
        _ samples: [HealthKitSleepSample],
        in contexts: inout [String: HealthKitSleepContext]
    ) -> Set<HealthKitSleepDayKey> {
        var affected = Set<HealthKitSleepDayKey>()
        for sample in samples {
            let day = HealthSleepAggregator.dayStart(for: sample.end)
            let key = HealthKitSleepDayKey(
                sourceName: sample.sourceName,
                dayStart: day.timeIntervalSince1970
            )
            contexts[sample.sourceRecordId] = HealthKitSleepContext(
                sourceName: key.sourceName,
                dayStart: key.dayStart
            )
            affected.insert(key)
        }
        return affected
    }

    private func querySleepSamples(
        from start: Date,
        to end: Date
    ) async throws -> [HealthKitSleepSample] {
        let predicate = HKQuery.predicateForSamples(withStart: start, end: end, options: [])
        return try await withCheckedThrowingContinuation { (continuation: SleepContinuation) in
            let query = HKSampleQuery(
                sampleType: HKCategoryType(.sleepAnalysis),
                predicate: predicate,
                limit: HKObjectQueryNoLimit,
                sortDescriptors: nil
            ) { _, samples, error in
                if let error {
                    continuation.resume(
                        throwing: HealthSourceError.queryFailed(error.localizedDescription)
                    )
                    return
                }
                let mapped = (samples ?? []).compactMap { HealthKitExtractor.sleepSample(from: $0) }
                continuation.resume(returning: mapped)
            }
            healthStore.execute(query)
        }
    }
}
