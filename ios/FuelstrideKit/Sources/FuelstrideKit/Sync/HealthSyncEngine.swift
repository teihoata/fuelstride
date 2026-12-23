import Foundation

/// Pulls changes from a health source, writes mapped records to the outbox,
/// and uploads them to `/v1/ingest/batch` in batches of at most 500 with an
/// idempotency key and retry with backoff.
public struct HealthSyncEngine: Sendable {
    public static let ingestPath = "/v1/ingest/batch"
    public static let maxBatchRecords = 500
    public static let defaultCursorKey = "health.apple_health.cursor"

    let source: any HealthSyncSource
    let outbox: any OutboxStore
    let cursorStore: any CursorStore
    let api: APIClient
    let retryPolicy: RetryPolicy
    let cursorKey: String
    let sleeper: @Sendable (Double) async -> Void

    public init(
        source: any HealthSyncSource,
        outbox: any OutboxStore,
        cursorStore: any CursorStore,
        api: APIClient,
        retryPolicy: RetryPolicy = RetryPolicy(),
        cursorKey: String = HealthSyncEngine.defaultCursorKey,
        sleeper: @escaping @Sendable (Double) async -> Void = { seconds in
            let clamped = min(max(0, seconds), 86_400)
            let nanoseconds = UInt64(clamped * 1_000_000_000)
            try? await Task.sleep(nanoseconds: nanoseconds)
        }
    ) {
        self.source = source
        self.outbox = outbox
        self.cursorStore = cursorStore
        self.api = api
        self.retryPolicy = retryPolicy
        self.cursorKey = cursorKey
        self.sleeper = sleeper
    }

    public func sync(userId: String) async -> HealthSyncResult {
        let cursor = try? await cursorStore.cursor(for: cursorKey)
        let changes: HealthChangeBatch
        do {
            changes = try await source.fetchChanges(cursor: cursor)
        } catch let error as HealthSourceError {
            return await sourceFailure(error)
        } catch {
            return await sourceFailure(.queryFailed(String(describing: error)))
        }
        let mapped = HealthMapper.map(changes, userId: userId)
        let enqueueResult = await enqueue(mapped)
        if let nextCursor = changes.nextCursor, enqueueResult.failed == 0 {
            try? await cursorStore.setCursor(nextCursor, for: cursorKey)
        }
        let upload = await uploadAll()
        let remaining = await remainingCount()
        return HealthSyncResult(
            fetched: changes.recordCount,
            enqueued: enqueueResult.enqueued,
            uploaded: upload.uploaded,
            remaining: remaining,
            skipped: mapped.dropped + enqueueResult.failed + upload.discarded,
            retries: upload.retries,
            stoppedOffline: upload.stoppedOffline,
            error: upload.error,
            sourceError: nil
        )
    }

    private func sourceFailure(_ error: HealthSourceError) async -> HealthSyncResult {
        let upload = await uploadAll()
        let remaining = await remainingCount()
        return HealthSyncResult(
            uploaded: upload.uploaded,
            remaining: remaining,
            skipped: upload.discarded,
            retries: upload.retries,
            stoppedOffline: upload.stoppedOffline,
            error: upload.error,
            sourceError: error
        )
    }
}

private extension HealthSyncEngine {
    struct UploadTotals {
        var uploaded = 0
        var retries = 0
        var discarded = 0
        var stoppedOffline = false
        var error: APIError?
    }

    struct PreparedBatch {
        let items: [OutboxItem]
        let body: IngestBatchBody
        let recordCount: Int
        let idempotencyKey: String
    }

    struct BatchPlan {
        let batch: PreparedBatch?
        let consumed: Int
        let discarded: Int
    }

    enum SendOutcome {
        case success(recordCount: Int, retries: Int)
        case permanent(APIError, retries: Int)
        case exhausted(APIError, retries: Int)
        case offline(retries: Int)
    }

    func enqueue(_ mapped: MappedHealthBatch) async -> (enqueued: Int, failed: Int) {
        let existing = await healthOutboxItems()
        var seen = Set(existing.map(\.id))
        var enqueued = 0
        var failed = 0
        let createdAt = Date()

        func add(id: String, body: IngestBatchBody) async {
            guard !seen.contains(id) else { return }
            guard let data = try? JSONEncoder().encode(body) else {
                failed += 1
                return
            }
            let item = OutboxItem(
                id: id,
                method: HTTPMethod.post.rawValue,
                path: Self.ingestPath,
                body: data,
                createdAt: createdAt
            )
            do {
                try await outbox.enqueue(item)
                seen.insert(id)
                enqueued += 1
            } catch {
                failed += 1
            }
        }

        for workout in mapped.workouts {
            await add(id: "health-workout-\(workout.id)", body: IngestBatchBody(workouts: [workout]))
        }
        for sample in mapped.samples {
            // An hourly total keeps its id while its value changes, so the value is part of the
            // item's id: a new total is queued, and is sent under a new idempotency key.
            let value = StableHash.hex(sample.value.bitPattern)
            await add(id: "health-sample-\(sample.id)-\(value)", body: IngestBatchBody(samples: [sample]))
        }
        for session in mapped.sleep {
            await add(id: "health-sleep-\(session.id)", body: IngestBatchBody(sleep: [session]))
        }
        for deletion in mapped.deletions {
            let hash = StableHash.hex(StableHash.fnv1a64(deletion.sourceRecordId))
            let id = "health-deletion-\(deletion.kind.rawValue)-\(hash)"
            await add(id: id, body: IngestBatchBody(deletions: [deletion]))
        }
        return (enqueued, failed)
    }

    func uploadAll() async -> UploadTotals {
        var totals = UploadTotals()
        var items = await healthOutboxItems()
        while !items.isEmpty {
            let plan = await buildBatch(from: items)
            totals.discarded += plan.discarded
            items.removeFirst(plan.consumed)
            guard let batch = plan.batch else { continue }
            let outcome = await send(batch)
            switch outcome {
            case .success(let count, let retries):
                totals.uploaded += count
                totals.retries += retries
                await remove(batch.items)
            case .permanent(let error, let retries):
                totals.retries += retries
                totals.error = error
                await remove(batch.items)
            case .exhausted(let error, let retries):
                totals.retries += retries
                totals.error = error
                return totals
            case .offline(let retries):
                totals.retries += retries
                totals.stoppedOffline = true
                return totals
            }
        }
        return totals
    }

    func buildBatch(from items: [OutboxItem]) async -> BatchPlan {
        var chosen: [OutboxItem] = []
        var workouts: [Workout] = []
        var samples: [MetricSample] = []
        var sleep: [SleepSession] = []
        var deletions: [IngestDeletion] = []
        var total = 0
        var consumed = 0
        var discarded = 0

        for item in items {
            if total >= Self.maxBatchRecords { break }
            guard let data = item.body,
                  let body = try? JSONDecoder().decode(IngestBatchBody.self, from: data)
            else {
                await discard(item, counter: &discarded)
                consumed += 1
                continue
            }
            let count = Self.recordCount(of: body)
            if count == 0 || count > Self.maxBatchRecords || total + count > Self.maxBatchRecords {
                if total == 0 {
                    await discard(item, counter: &discarded)
                    consumed += 1
                    continue
                }
                break
            }
            chosen.append(item)
            workouts += body.workouts ?? []
            samples += body.samples ?? []
            sleep += body.sleep ?? []
            deletions += body.deletions ?? []
            total += count
            consumed += 1
        }

        guard total > 0 else {
            return BatchPlan(batch: nil, consumed: consumed, discarded: discarded)
        }
        let idSource = chosen.map(\.id).joined(separator: "|")
        let key = "health-" + StableHash.hex(StableHash.fnv1a64(idSource))
        let body = IngestBatchBody(
            workouts: workouts.isEmpty ? nil : workouts,
            samples: samples.isEmpty ? nil : samples,
            sleep: sleep.isEmpty ? nil : sleep,
            deletions: deletions.isEmpty ? nil : deletions
        )
        let batch = PreparedBatch(
            items: chosen,
            body: body,
            recordCount: total,
            idempotencyKey: key
        )
        return BatchPlan(batch: batch, consumed: consumed, discarded: discarded)
    }

    static func recordCount(of body: IngestBatchBody) -> Int {
        (body.workouts?.count ?? 0)
            + (body.samples?.count ?? 0)
            + (body.sleep?.count ?? 0)
            + (body.deletions?.count ?? 0)
    }

    func send(_ batch: PreparedBatch) async -> SendOutcome {
        var attempt = 1
        var retries = 0
        var items = batch.items
        while true {
            let result = await api.ingestHealthBatch(batch.body, idempotencyKey: batch.idempotencyKey)
            switch result {
            case .success:
                return .success(recordCount: batch.recordCount, retries: retries)
            case .offline:
                return .offline(retries: retries)
            case .failure(let error):
                if !Self.isTransient(error.code) {
                    return .permanent(error, retries: retries)
                }
                items = await recordAttempt(items)
                if attempt >= retryPolicy.maxAttempts {
                    return .exhausted(error, retries: retries)
                }
                await sleeper(retryPolicy.delayS(afterAttempt: attempt))
                attempt += 1
                retries += 1
            }
        }
    }

    func recordAttempt(_ items: [OutboxItem]) async -> [OutboxItem] {
        var updatedItems: [OutboxItem] = []
        updatedItems.reserveCapacity(items.count)
        for item in items {
            var updated = item
            updated.attempts += 1
            try? await outbox.update(updated)
            updatedItems.append(updated)
        }
        return updatedItems
    }

    func discard(_ item: OutboxItem, counter: inout Int) async {
        try? await outbox.remove(id: item.id)
        counter += 1
    }

    func remove(_ items: [OutboxItem]) async {
        for item in items {
            try? await outbox.remove(id: item.id)
        }
    }

    func healthOutboxItems() async -> [OutboxItem] {
        let items = (try? await outbox.items()) ?? []
        return items.filter { item in
            item.method == HTTPMethod.post.rawValue && item.path == Self.ingestPath
        }
    }

    func remainingCount() async -> Int {
        let items = await healthOutboxItems()
        return items.count
    }
}

extension HealthSyncEngine {
    /// Whether a failure is worth trying again.
    static func isTransient(_ code: APIErrorCode) -> Bool {
        switch code {
        case .unauthorized,
             .rateLimited,
             .featureUnavailable,
             .upstreamError,
             .internalError:
            return true
        case .validationError,
             .forbidden,
             .consentRequired,
             .notFound,
             .conflict,
             .payloadTooLarge,
             .unsupportedMediaType:
            return false
        }
    }
}
