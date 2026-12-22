import Foundation

/// Sends what was read from an export through `/v1/ingest/batch`, a batch at a time.
///
/// It remembers how far it got, so sending can carry on after a lost connection. Running a whole
/// import again is also safe: every record has a stable id and the server replaces it.
public struct HealthImportUpload: Sendable {
    /// The pause between requests. The server allows 120 a minute for each person; this stays
    /// under 90 and leaves room for the rest of the app.
    static let pacingS = 0.7
    static let rateLimitWaitS = 30.0
    static let maxRateLimitWaits = 10

    public enum Stop: Equatable, Sendable {
        case offline
        case failed(APIError)
    }

    public typealias Send = @Sendable (IngestBatchBody, String) async -> APIResult<IngestBatchResponse>
    public typealias Sleep = @Sendable (Double) async throws -> Void

    private let data: HealthChangeBatch
    private let userId: String
    public private(set) var sentBatches = 0

    public init(data: HealthChangeBatch, userId: String) {
        self.data = data
        self.userId = userId
    }

    public var totalBatches: Int {
        let size = HealthSyncEngine.maxBatchRecords
        return (data.recordCount + size - 1) / size
    }

    /// The records of one batch: workouts first, then sleep, then measurements, so what matters
    /// most is in place if the upload is interrupted.
    func body(at index: Int) -> IngestBatchBody {
        let size = HealthSyncEngine.maxBatchRecords
        var skip = index * size
        var room = size
        func take<Element>(_ items: [Element]) -> [Element] {
            let start = min(skip, items.count)
            skip -= start
            let count = min(room, items.count - start)
            room -= count
            return Array(items[start..<start + count])
        }
        let chunk = HealthChangeBatch(
            workouts: take(data.workouts),
            metrics: [],
            sleep: take(data.sleep)
        )
        var withMetrics = chunk
        withMetrics.metrics = take(data.metrics)
        let mapped = HealthMapper.map(withMetrics, userId: userId)
        return IngestBatchBody(
            workouts: mapped.workouts.isEmpty ? nil : mapped.workouts,
            samples: mapped.samples.isEmpty ? nil : mapped.samples,
            sleep: mapped.sleep.isEmpty ? nil : mapped.sleep
        )
    }

    /// Sends the remaining batches. Returns nil when everything is sent, or why it stopped.
    /// Throws `CancellationError` when cancelled.
    @MainActor
    public mutating func run(
        send: Send,
        sleep: Sleep,
        retryPolicy: RetryPolicy = RetryPolicy(maxAttempts: 4, baseDelayS: 2),
        progress: @MainActor (Int, Int) -> Void
    ) async throws -> Stop? {
        let total = totalBatches
        while sentBatches < total {
            try Task.checkCancellation()
            let body = body(at: sentBatches)
            // One key per batch, kept across its retries.
            let key = "export-" + UUID().uuidString
            var attempt = 1
            var rateLimitWaits = 0
            sending: while true {
                if body.workouts == nil, body.samples == nil, body.sleep == nil { break }
                let result = await send(body, key)
                try Task.checkCancellation()
                switch result {
                case .success:
                    break sending
                case .offline:
                    guard attempt < retryPolicy.maxAttempts else { return .offline }
                    try await sleep(retryPolicy.delayS(afterAttempt: attempt))
                    attempt += 1
                case .failure(let error):
                    if error.code == .rateLimited, rateLimitWaits < Self.maxRateLimitWaits {
                        rateLimitWaits += 1
                        try await sleep(Self.rateLimitWaitS)
                    } else if HealthSyncEngine.isTransient(error.code), attempt < retryPolicy.maxAttempts {
                        try await sleep(retryPolicy.delayS(afterAttempt: attempt))
                        attempt += 1
                    } else {
                        return .failed(error)
                    }
                }
            }
            sentBatches += 1
            progress(sentBatches, total)
            if sentBatches < total { try await sleep(Self.pacingS) }
        }
        return nil
    }
}
