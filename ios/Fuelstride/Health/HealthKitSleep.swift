import Foundation
import HealthKit
import FuelstrideKit

/// One sleep analysis sample from HealthKit.
struct HealthKitSleepSample: Equatable {
    let sourceRecordId: String
    let sourceBundle: String
    let start: Date
    let end: Date
    let stage: HealthKitSleepStage
}

enum HealthKitSleepStage: Equatable {
    case inBed
    case awake
    case light
    case deep
    case rem
}

/// Where a sleep sample belongs, persisted in the sync cursor so deletions can
/// rebuild the right night.
struct HealthKitSleepContext: Codable, Equatable {
    let sourceBundle: String
    let dayStart: Double
}

struct HealthKitSleepDayKey: Hashable {
    let sourceBundle: String
    let dayStart: Double
}

/// Groups HealthKit sleep stage samples into one session per source and night.
enum HealthKitSleepAggregator {
    static func dayStart(for date: Date) -> Date {
        Calendar.current.startOfDay(for: date)
    }

    static func recordID(dayStart: Date, sourceBundle: String) -> String {
        "sleep-\(Int(dayStart.timeIntervalSince1970))-\(sourceBundle)"
    }

    static func session(
        samples: [HealthKitSleepSample],
        sourceBundle: String,
        dayStart: Date
    ) -> HealthSleepRecord? {
        let daySamples = samples.filter { sample in
            sample.sourceBundle == sourceBundle && Self.dayStart(for: sample.end) == dayStart
        }
        guard let first = daySamples.min(by: { $0.start < $1.start }),
              let last = daySamples.max(by: { $0.end < $1.end })
        else {
            return nil
        }
        let stages = stageDurations(daySamples)
        var efficiency: Double?
        if let stages {
            let total = stages.awakeS + stages.lightS + stages.deepS + stages.remS
            let asleep = stages.lightS + stages.deepS + stages.remS
            if total > 0 {
                efficiency = (asleep / total * 100).rounded()
            }
        }
        return HealthSleepRecord(
            sourceRecordId: recordID(dayStart: dayStart, sourceBundle: sourceBundle),
            start: first.start,
            end: last.end,
            stages: stages,
            efficiencyPct: efficiency
        )
    }

    private static func stageDurations(_ samples: [HealthKitSleepSample]) -> HealthSleepStages? {
        var awake = 0.0
        var light = 0.0
        var deep = 0.0
        var rem = 0.0
        var hasStage = false
        for sample in samples {
            let duration = max(0, sample.end.timeIntervalSince(sample.start))
            switch sample.stage {
            case .inBed:
                continue
            case .awake:
                awake += duration
                hasStage = true
            case .light:
                light += duration
                hasStage = true
            case .deep:
                deep += duration
                hasStage = true
            case .rem:
                rem += duration
                hasStage = true
            }
        }
        guard hasStage else { return nil }
        return HealthSleepStages(awakeS: awake, lightS: light, deepS: deep, remS: rem)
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
                sourceBundle: context.sourceBundle,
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
                sourceBundle: key.sourceBundle,
                dayStart: day
            ) {
                recordsByID[record.sourceRecordId] = record
                for sample in samples where sample.sourceBundle == key.sourceBundle
                    && HealthKitSleepAggregator.dayStart(for: sample.end) == day {
                    updated[sample.sourceRecordId] = HealthKitSleepContext(
                        sourceBundle: key.sourceBundle,
                        dayStart: key.dayStart
                    )
                }
            } else if deletedDays.contains(key) {
                let id = HealthKitSleepAggregator.recordID(
                    dayStart: day,
                    sourceBundle: key.sourceBundle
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
            let day = HealthKitSleepAggregator.dayStart(for: sample.end)
            let key = HealthKitSleepDayKey(
                sourceBundle: sample.sourceBundle,
                dayStart: day.timeIntervalSince1970
            )
            contexts[sample.sourceRecordId] = HealthKitSleepContext(
                sourceBundle: key.sourceBundle,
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
