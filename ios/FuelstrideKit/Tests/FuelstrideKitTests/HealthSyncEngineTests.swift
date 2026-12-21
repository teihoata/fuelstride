import Foundation
#if canImport(FoundationNetworking)
import FoundationNetworking
#endif
import Testing
@testable import FuelstrideKit

@Suite struct HealthSyncEngineTests {
    @Test func syncFetchesEnqueuesUploadsAndPersistsCursor() async throws {
        let source = FakeHealthSource([
            .success(makeInitialBatch()),
            .success(HealthChangeBatch(nextCursor: "cursor-1"))
        ])
        let outbox = InMemoryOutboxStore()
        let cursors = InMemoryCursorStore()
        let transport = makeTransport([successReply])
        let engine = HealthSyncEngine(
            source: source,
            outbox: outbox,
            cursorStore: cursors,
            api: makeTestClient(transport)
        ) { _ in }

        let result = await engine.sync(userId: syncUserID)
        #expect(result.fetched == 4)
        #expect(result.enqueued == 4)
        #expect(result.uploaded == 4)
        #expect(result.remaining == 0)
        #expect(result.skipped == 0)
        #expect(result.retries == 0)
        #expect(!result.stoppedOffline)
        #expect(result.error == nil)
        #expect(result.sourceError == nil)
        #expect(try await cursors.cursor(for: HealthSyncEngine.defaultCursorKey) == "cursor-1")
        #expect(try await outbox.items().isEmpty)

        let request = try #require(transport.requests.first)
        #expect(transport.requests.count == 1)
        #expect(request.httpMethod == "POST")
        #expect(request.url?.path == "/v1/ingest/batch")
        let key = try #require(request.value(forHTTPHeaderField: "Idempotency-Key"))
        #expect(key.hasPrefix("health-"))
        #expect(request.value(forHTTPHeaderField: "Authorization") == "Bearer access-1")
        let body = try StrictJSONDecoder().decode(IngestBatchBody.self, from: try requireBody(request))
        #expect(body.workouts?.count == 1)
        #expect(body.samples?.count == 1)
        #expect(body.sleep?.count == 1)
        #expect(body.deletions?.count == 1)
        #expect(body.deletions?.first?.sourceRecordId == "hk-deleted-1")
        #expect(body.workouts?.first?.originApp == "Apple Watch")
        #expect(body.workouts?.first?.originDevice == "Apple Watch Series 9")

        let second = await engine.sync(userId: syncUserID)
        #expect(second.fetched == 0)
        #expect(second.uploaded == 0)
        let sentCursors = await source.requestedCursors()
        #expect(sentCursors.map { $0 ?? "none" } == ["none", "cursor-1"])
    }

    @Test func batchesAtMostFiveHundredRecords() async throws {
        let records = (0..<1205).map(metricRecord)
        let source = FakeHealthSource([.success(HealthChangeBatch(metrics: records, nextCursor: "cursor-big"))])
        let outbox = InMemoryOutboxStore()
        let transport = makeTransport([.ok(json: #"{"workouts":0,"samples":1,"sleep":0}"#)])
        let engine = HealthSyncEngine(
            source: source,
            outbox: outbox,
            cursorStore: InMemoryCursorStore(),
            api: makeTestClient(transport)
        ) { _ in }

        let result = await engine.sync(userId: syncUserID)
        #expect(result.enqueued == 1205)
        #expect(result.uploaded == 1205)
        #expect(result.remaining == 0)
        #expect(transport.requests.count == 3)

        let sizes = try transport.requests.map { request in
            let body = try StrictJSONDecoder().decode(IngestBatchBody.self, from: try requireBody(request))
            return body.samples?.count ?? 0
        }
        #expect(sizes == [500, 500, 205])
        let keys = try transport.requests.map { request in
            try #require(request.value(forHTTPHeaderField: "Idempotency-Key"))
        }
        #expect(Set(keys).count == 3)
        #expect(try await outbox.items().isEmpty)
    }

    @Test func offlineStopsWithoutRetryAndKeepsItems() async throws {
        let source = FakeHealthSource([.success(HealthChangeBatch(metrics: [metricRecord(0)]))])
        let outbox = InMemoryOutboxStore()
        let recorder = SleepRecorder()
        let transport = makeTransport([.offline])
        let engine = HealthSyncEngine(
            source: source,
            outbox: outbox,
            cursorStore: InMemoryCursorStore(),
            api: makeTestClient(transport)
        ) { await recorder.sleep($0) }

        let result = await engine.sync(userId: syncUserID)
        #expect(result.stoppedOffline)
        #expect(result.uploaded == 0)
        #expect(result.remaining == 1)
        #expect(result.retries == 0)
        #expect(result.error == nil)
        #expect(transport.requests.count == 1)
        #expect(await recorder.delays().isEmpty)
        let kept = try await outbox.items()
        #expect(kept.count == 1)
        #expect(kept.first?.attempts == 0)
    }

    @Test func partialFailureKeepsFailedBatchOnly() async throws {
        let records = (0..<501).map(metricRecord)
        let source = FakeHealthSource([
            .success(HealthChangeBatch(metrics: records, nextCursor: "cursor-501")),
            .success(HealthChangeBatch(nextCursor: "cursor-501"))
        ])
        let outbox = InMemoryOutboxStore()
        let cursors = InMemoryCursorStore()
        let recorder = SleepRecorder()
        let transport = makeTransport([
            successReply,
            .error(status: 503, code: "feature_unavailable"),
            .error(status: 503, code: "feature_unavailable"),
            .error(status: 503, code: "feature_unavailable")
        ])
        let policy = RetryPolicy(maxAttempts: 3, baseDelayS: 1, multiplier: 2, maxDelayS: 60)
        let engine = HealthSyncEngine(
            source: source,
            outbox: outbox,
            cursorStore: cursors,
            api: makeTestClient(transport),
            retryPolicy: policy
        ) { await recorder.sleep($0) }

        let result = await engine.sync(userId: syncUserID)
        #expect(result.uploaded == 500)
        #expect(result.remaining == 1)
        #expect(result.retries == 2)
        #expect(result.error?.code == .featureUnavailable)
        #expect(await recorder.delays() == [1, 2])
        #expect(transport.requests.count == 4)
        let remaining = try await outbox.items()
        #expect(remaining.count == 1)
        let bodyData = try #require(remaining.first?.body)
        let body = try StrictJSONDecoder().decode(IngestBatchBody.self, from: bodyData)
        #expect(body.samples?.first?.sourceRecordId == "hk-step-500")
        #expect(try await cursors.cursor(for: HealthSyncEngine.defaultCursorKey) == "cursor-501")

        let recovery = makeTransport([successReply])
        let nextEngine = HealthSyncEngine(
            source: source,
            outbox: outbox,
            cursorStore: cursors,
            api: makeTestClient(recovery),
            retryPolicy: policy
        ) { _ in }
        let next = await nextEngine.sync(userId: syncUserID)
        #expect(next.uploaded == 1)
        #expect(next.remaining == 0)
        #expect(try await outbox.items().isEmpty)
    }

    @Test func permanentFailureDropsBatchAndContinues() async throws {
        let records = (0..<502).map(metricRecord)
        let source = FakeHealthSource([.success(HealthChangeBatch(metrics: records))])
        let outbox = InMemoryOutboxStore()
        let recorder = SleepRecorder()
        let transport = makeTransport([
            .error(status: 400, code: "validation_error"),
            successReply
        ])
        let engine = HealthSyncEngine(
            source: source,
            outbox: outbox,
            cursorStore: InMemoryCursorStore(),
            api: makeTestClient(transport)
        ) { await recorder.sleep($0) }

        let result = await engine.sync(userId: syncUserID)
        #expect(result.uploaded == 2)
        #expect(result.remaining == 0)
        #expect(result.retries == 0)
        #expect(result.error?.code == .validationError)
        #expect(transport.requests.count == 2)
        #expect(await recorder.delays().isEmpty)
        #expect(try await outbox.items().isEmpty)
    }

    @Test func enqueueFailureKeepsCursorSoRecordsAreNotLost() async throws {
        let source = FakeHealthSource([
            .success(HealthChangeBatch(metrics: [metricRecord(0)], nextCursor: "cursor-1"))
        ])
        let outbox = FailingOutboxStore()
        let cursors = InMemoryCursorStore()
        let transport = makeTransport([successReply])
        let engine = HealthSyncEngine(
            source: source,
            outbox: outbox,
            cursorStore: cursors,
            api: makeTestClient(transport)
        ) { _ in }

        let result = await engine.sync(userId: syncUserID)
        #expect(result.fetched == 1)
        #expect(result.enqueued == 0)
        #expect(result.skipped == 1)
        #expect(result.uploaded == 0)
        #expect(try await cursors.cursor(for: HealthSyncEngine.defaultCursorKey) == nil)
    }

    @Test func corruptOutboxItemIsDiscarded() async throws {
        let outbox = InMemoryOutboxStore(items: [
            OutboxItem(
                id: "health-corrupt",
                method: "POST",
                path: HealthSyncEngine.ingestPath,
                body: Data("not-json".utf8),
                createdAt: syncBaseDate
            )
        ])
        let source = FakeHealthSource([.success(HealthChangeBatch())])
        let transport = makeTransport([successReply])
        let engine = HealthSyncEngine(
            source: source,
            outbox: outbox,
            cursorStore: InMemoryCursorStore(),
            api: makeTestClient(transport)
        ) { _ in }

        let result = await engine.sync(userId: syncUserID)
        #expect(result.skipped == 1)
        #expect(result.uploaded == 0)
        #expect(result.remaining == 0)
        #expect(transport.requests.isEmpty)
        #expect(try await outbox.items().isEmpty)
    }

    @Test func sourceFailureReportsErrorWithoutFetching() async throws {
        let source = FakeHealthSource([.failure(.unauthorized)])
        let transport = makeTransport([successReply])
        let engine = HealthSyncEngine(
            source: source,
            outbox: InMemoryOutboxStore(),
            cursorStore: InMemoryCursorStore(),
            api: makeTestClient(transport)
        ) { _ in }

        let result = await engine.sync(userId: syncUserID)
        #expect(result.sourceError == .unauthorized)
        #expect(result.fetched == 0)
        #expect(result.uploaded == 0)
        #expect(result.remaining == 0)
        #expect(transport.requests.isEmpty)
    }
}
