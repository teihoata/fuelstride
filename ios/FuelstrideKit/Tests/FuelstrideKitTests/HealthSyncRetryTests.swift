import Foundation
#if canImport(FoundationNetworking)
import FoundationNetworking
#endif
import Testing
@testable import FuelstrideKit

@Suite struct HealthSyncRetryTests {
    @Test func retriesTransientFailureWithExponentialBackoff() async throws {
        let source = FakeHealthSource([.success(HealthChangeBatch(metrics: [metricRecord(0)]))])
        let outbox = InMemoryOutboxStore()
        let recorder = SleepRecorder()
        let transport = makeTransport([
            .error(status: 503, code: "feature_unavailable"),
            .error(status: 503, code: "feature_unavailable"),
            successReply
        ])
        let policy = RetryPolicy(maxAttempts: 3, baseDelayS: 1, multiplier: 2, maxDelayS: 60)
        let engine = HealthSyncEngine(
            source: source,
            outbox: outbox,
            cursorStore: InMemoryCursorStore(),
            api: makeTestClient(transport),
            retryPolicy: policy
        ) { await recorder.sleep($0) }

        let result = await engine.sync(userId: syncUserID)
        #expect(result.uploaded == 1)
        #expect(result.remaining == 0)
        #expect(result.retries == 2)
        #expect(result.error == nil)
        #expect(await recorder.delays() == [1, 2])
        #expect(transport.requests.count == 3)
        let keys = try transport.requests.map { request in
            try #require(request.value(forHTTPHeaderField: "Idempotency-Key"))
        }
        #expect(Set(keys).count == 1)
        #expect(try await outbox.items().isEmpty)
    }

    @Test func exhaustedRetryLeavesOutboxForNextRun() async throws {
        let source = FakeHealthSource([
            .success(HealthChangeBatch(metrics: [metricRecord(1)])),
            .success(HealthChangeBatch())
        ])
        let outbox = InMemoryOutboxStore()
        let cursors = InMemoryCursorStore()
        let recorder = SleepRecorder()
        let failing = makeTransport([.error(status: 503, code: "feature_unavailable")])
        let policy = RetryPolicy(maxAttempts: 3, baseDelayS: 1, multiplier: 2, maxDelayS: 60)
        let firstEngine = HealthSyncEngine(
            source: source,
            outbox: outbox,
            cursorStore: cursors,
            api: makeTestClient(failing),
            retryPolicy: policy
        ) { await recorder.sleep($0) }

        let first = await firstEngine.sync(userId: syncUserID)
        #expect(first.uploaded == 0)
        #expect(first.remaining == 1)
        #expect(first.retries == 2)
        #expect(first.error?.code == .featureUnavailable)
        #expect(await recorder.delays() == [1, 2])
        #expect(failing.requests.count == 3)
        let kept = try await outbox.items()
        #expect(kept.count == 1)
        #expect(kept.first?.attempts == 3)

        let retryRecorder = SleepRecorder()
        let succeeding = makeTransport([successReply])
        let secondEngine = HealthSyncEngine(
            source: source,
            outbox: outbox,
            cursorStore: cursors,
            api: makeTestClient(succeeding),
            retryPolicy: policy
        ) { await retryRecorder.sleep($0) }
        let second = await secondEngine.sync(userId: syncUserID)
        #expect(second.uploaded == 1)
        #expect(second.remaining == 0)
        #expect(second.retries == 0)
        #expect(await retryRecorder.delays().isEmpty)
        #expect(try await outbox.items().isEmpty)
    }
}
