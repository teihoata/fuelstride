import Foundation
import HealthKit
import FuelstrideKit

/// Reads Apple Health with anchored object queries whose anchors travel in the
/// sync cursor, so deletions and new samples are delivered incrementally.
actor HealthKitSyncSource: HealthSyncSource {
    let healthStore: HKHealthStore
    private var observers: [HKObserverQuery] = []

    init(healthStore: HKHealthStore = HKHealthStore()) {
        self.healthStore = healthStore
    }

    func requestAuthorization() async throws -> HealthPermissionStatus {
        guard HKHealthStore.isHealthDataAvailable() else {
            return .unavailable
        }
        do {
            try await requestReadAuthorization()
            return .requested
        } catch {
            return .declined
        }
    }

    func authorizationState() async -> HealthAuthorizationState {
        guard HKHealthStore.isHealthDataAvailable() else {
            return .unavailable
        }
        do {
            let status: HKAuthorizationRequestStatus = try await withCheckedThrowingContinuation { continuation in
                healthStore.getRequestStatusForAuthorization(
                    toShare: [],
                    read: Self.readTypes()
                ) { status, error in
                    if let error {
                        continuation.resume(throwing: error)
                    } else {
                        continuation.resume(returning: status)
                    }
                }
            }
            switch status {
            case .unnecessary:
                return .authorized
            case .shouldRequest, .unknown:
                return .notDetermined
            @unknown default:
                return .notDetermined
            }
        } catch {
            return .denied
        }
    }

    func requestReadAuthorization() async throws {
        guard HKHealthStore.isHealthDataAvailable() else {
            throw HealthSourceError.unavailable
        }
        try await withCheckedThrowingContinuation { (continuation: CheckedContinuation<Void, Error>) in
            healthStore.requestAuthorization(toShare: [], read: Self.readTypes()) { success, error in
                if let error = error as NSError? {
                    continuation.resume(
                        throwing: HealthSourceError.fromHealthKit(
                            domain: error.domain,
                            code: error.code,
                            description: error.localizedDescription
                        )
                    )
                } else if success {
                    continuation.resume()
                } else {
                    continuation.resume(throwing: HealthSourceError.unauthorized)
                }
            }
        }
    }

    func fetchChanges(cursor: String?) async throws -> HealthChangeBatch {
        guard HKHealthStore.isHealthDataAvailable() else {
            throw HealthSourceError.unavailable
        }
        let state = Self.decodeCursor(cursor)
        var anchors = state.anchors
        var sleepContexts = state.sleepContexts ?? [:]
        var batch = HealthChangeBatch()

        let workoutResult: AnchoredResult<HealthWorkoutRecord> = try await anchoredQuery(
            type: HKObjectType.workoutType(),
            anchor: anchors["workout"]
        ) { sample in
            HealthKitExtractor.workoutRecord(from: sample)
        }
        batch.workouts += workoutResult.items
        batch.deletions += workoutResult.deletedIDs.map {
            HealthDeletion(kind: .workout, sourceRecordId: $0)
        }
        if let anchor = workoutResult.anchor {
            anchors["workout"] = anchor
        }

        try await fetchQuantityChanges(into: &batch, anchors: &anchors)

        let sleepChange = try await fetchSleepChanges(
            anchor: anchors["sleep"],
            contexts: sleepContexts
        )
        batch.sleep += sleepChange.records
        batch.deletions += sleepChange.deletions
        sleepContexts = sleepChange.contexts
        if let anchor = sleepChange.anchor {
            anchors["sleep"] = anchor
        }

        let nextState = AnchorState(
            anchors: anchors,
            sleepContexts: sleepContexts.isEmpty ? nil : sleepContexts
        )
        batch.nextCursor = Self.encodeCursor(nextState)
        return batch
    }

    private func fetchQuantityChanges(
        into batch: inout HealthChangeBatch,
        anchors: inout [String: String]
    ) async throws {
        for query in Self.quantityQueries() {
            let kind = query.kind
            if HealthHourly.isCumulative(kind) {
                let change = try await fetchHourlyChanges(type: query.type, kind: kind, anchor: anchors[query.key])
                batch.metrics += change.records
                batch.deletions += change.deletions
                if let anchor = change.anchor {
                    anchors[query.key] = anchor
                }
                continue
            }
            let result: AnchoredResult<HealthMetricRecord> = try await anchoredQuery(
                type: query.type,
                anchor: anchors[query.key]
            ) { sample in
                HealthKitExtractor.metricRecord(from: sample, kind: kind)
            }
            batch.metrics += result.items
            batch.deletions += result.deletedIDs.map {
                HealthDeletion(kind: .sample, sourceRecordId: $0)
            }
            if let anchor = result.anchor {
                anchors[query.key] = anchor
            }
        }
    }

    /// Asks HealthKit to wake the app when any read type changes and starts
    /// observer queries that call `onChange`.
    func startBackgroundDelivery(
        onChange: @escaping @Sendable () async -> Void
    ) async throws {
        guard HKHealthStore.isHealthDataAvailable() else {
            throw HealthSourceError.unavailable
        }
        for type in Self.sampleTypes() {
            try await enableBackgroundDelivery(for: type)
            let query = HKObserverQuery(sampleType: type, predicate: nil) { _, completion, _ in
                let box = ObserverCompletion(completion)
                Task {
                    await onChange()
                    box.call()
                }
            }
            observers.append(query)
            healthStore.execute(query)
        }
    }

    func stopBackgroundDelivery() {
        for query in observers {
            healthStore.stop(query)
        }
        observers.removeAll()
    }

    private func enableBackgroundDelivery(for type: HKSampleType) async throws {
        try await withCheckedThrowingContinuation { (continuation: CheckedContinuation<Void, Error>) in
            healthStore.enableBackgroundDelivery(for: type, frequency: .immediate) { success, error in
                if let error {
                    continuation.resume(
                        throwing: HealthSourceError.queryFailed(error.localizedDescription)
                    )
                } else if success {
                    continuation.resume()
                } else {
                    continuation.resume(
                        throwing: HealthSourceError.queryFailed("Background delivery was not enabled")
                    )
                }
            }
        }
    }

    func anchoredQuery<T: Sendable>(
        type: HKSampleType,
        anchor anchorString: String?,
        map: @escaping @Sendable (HKSample) -> T?
    ) async throws -> AnchoredResult<T> {
        let anchor = anchorString.flatMap(Self.decodeAnchor)
        return try await withCheckedThrowingContinuation { (continuation: AnchoredContinuation<T>) in
            let query = HKAnchoredObjectQuery(
                type: type,
                predicate: nil,
                anchor: anchor,
                limit: HKObjectQueryNoLimit
            ) { _, samples, deletedObjects, newAnchor, error in
                if let error {
                    continuation.resume(
                        throwing: HealthSourceError.queryFailed(error.localizedDescription)
                    )
                    return
                }
                let items = (samples ?? []).compactMap(map)
                let deletedIDs = (deletedObjects ?? []).map { $0.uuid.uuidString }
                let next = newAnchor.flatMap(Self.encodeAnchor)
                continuation.resume(
                    returning: AnchoredResult(items: items, deletedIDs: deletedIDs, anchor: next)
                )
            }
            healthStore.execute(query)
        }
    }

    private static func quantityQueries() -> [QuantityQuery] {
        [
            QuantityQuery(key: "heartRate", type: HKQuantityType(.heartRate), kind: .heartRate),
            QuantityQuery(
                key: "restingHeartRate",
                type: HKQuantityType(.restingHeartRate),
                kind: .restingHeartRate
            ),
            QuantityQuery(
                key: "hrvSDNN",
                type: HKQuantityType(.heartRateVariabilitySDNN),
                kind: .hrvSDNN
            ),
            QuantityQuery(key: "steps", type: HKQuantityType(.stepCount), kind: .steps),
            QuantityQuery(key: "vo2Max", type: HKQuantityType(.vo2Max), kind: .vo2Max),
            QuantityQuery(key: "bodyMass", type: HKQuantityType(.bodyMass), kind: .bodyMassKg),
            QuantityQuery(
                key: "bodyFat",
                type: HKQuantityType(.bodyFatPercentage),
                kind: .bodyFatFraction
            ),
            QuantityQuery(
                key: "activeEnergy",
                type: HKQuantityType(.activeEnergyBurned),
                kind: .activeEnergyKcal
            ),
            QuantityQuery(
                key: "basalEnergy",
                type: HKQuantityType(.basalEnergyBurned),
                kind: .restingEnergyKcal
            )
        ]
    }

    private static func sampleTypes() -> [HKSampleType] {
        let quantities: [HKSampleType] = quantityQueries().map { query in query.type }
        return quantities + [HKCategoryType(.sleepAnalysis), HKObjectType.workoutType()]
    }

    private static func readTypes() -> Set<HKObjectType> {
        var types = Set<HKObjectType>()
        for type in sampleTypes() {
            types.insert(type as HKObjectType)
        }
        return types
    }

    private static func encodeAnchor(_ anchor: HKQueryAnchor) -> String? {
        try? NSKeyedArchiver.archivedData(
            withRootObject: anchor,
            requiringSecureCoding: true
        ).base64EncodedString()
    }

    private static func decodeAnchor(_ value: String) -> HKQueryAnchor? {
        guard let data = Data(base64Encoded: value) else {
            return nil
        }
        return try? NSKeyedUnarchiver.unarchivedObject(ofClass: HKQueryAnchor.self, from: data)
    }

    private static func decodeCursor(_ cursor: String?) -> AnchorState {
        guard let cursor,
              let data = cursor.data(using: .utf8),
              let state = try? JSONDecoder().decode(AnchorState.self, from: data)
        else {
            return AnchorState()
        }
        return state
    }

    private static func encodeCursor(_ state: AnchorState) -> String {
        let encoder = JSONEncoder()
        encoder.outputFormatting = [.sortedKeys]
        guard let data = try? encoder.encode(state),
              let string = String(data: data, encoding: .utf8)
        else {
            return "{}"
        }
        return string
    }
}

private struct AnchorState: Codable {
    var anchors: [String: String] = [:]
    var sleepContexts: [String: HealthKitSleepContext]?
}

private struct ObserverCompletion: @unchecked Sendable {
    private let block: () -> Void

    init(_ block: @escaping () -> Void) {
        self.block = block
    }

    func call() {
        block()
    }
}

private struct QuantityQuery {
    let key: String
    let type: HKQuantityType
    let kind: HealthMetricKind
}

private typealias AnchoredContinuation<T> = CheckedContinuation<AnchoredResult<T>, Error>

struct AnchoredResult<Value: Sendable>: Sendable {
    let items: [Value]
    let deletedIDs: [String]
    let anchor: String?
}
