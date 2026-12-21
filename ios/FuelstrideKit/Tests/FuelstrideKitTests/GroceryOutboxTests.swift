import Foundation
#if canImport(FoundationNetworking)
import FoundationNetworking
#endif
import Testing
@testable import FuelstrideKit

@Suite struct GroceryOutboxTests {
    @Test func offlineGroceryTickUpdatesCacheAndQueuesOutbox() async throws {
        let listId = "01936c8e-1c2a-7000-8000-000000000010"
        let itemId = "01936c8e-1c2a-7000-8000-000000000011"
        let listData = try FixtureLoader.data(named: "get-grocery-list.response.json")
        let cache = InMemoryCacheStore()
        try await cache.set(
            CachedEntry(data: listData, fetchedAt: Date(timeIntervalSince1970: 100)),
            forKey: "grocery.list.\(listId)"
        )
        let offlineTransport = StubTransport { _ in throw URLError(.notConnectedToInternet) }
        let outbox = InMemoryOutboxStore()
        let offlineRepository = GroceryRepository(
            api: makeTestClient(offlineTransport),
            cache: cache,
            outbox: outbox
        )
        let result = await offlineRepository.updateItem(
            listId: listId,
            itemId: itemId,
            body: GroceryItemUpdateBody(version: 1, checked: true)
        )
        #expect(result.isOffline)
        let queued = try await outbox.items()
        #expect(queued.count == 1)
        let item = try #require(queued.first)
        #expect(item.method == "PATCH")
        #expect(item.path == "/v1/grocery-lists/\(listId)/items/\(itemId)")
        let queuedBody = try StrictJSONDecoder().decode(
            GroceryItemUpdateBody.self,
            from: try #require(item.body)
        )
        #expect(queuedBody.checked == true)

        let entry = try #require(try await cache.entry(forKey: "grocery.list.\(listId)"))
        let cachedList = try StrictJSONDecoder().decode(GroceryList.self, from: entry.data)
        #expect(cachedList.items.first?.checked == true)

        let onlineTransport = StubTransport(json: "{}")
        let onlineRepository = GroceryRepository(
            api: makeTestClient(onlineTransport),
            cache: cache,
            outbox: outbox
        )
        let flush = await onlineRepository.flushOutbox()
        #expect(flush.sent == 1)
        #expect(flush.remaining == 0)
        #expect(!flush.stoppedOffline)
        let remainingItems = try await outbox.items()
        #expect(remainingItems.isEmpty)
        let replayed = try #require(onlineTransport.requests.first)
        #expect(replayed.httpMethod == "PATCH")
        #expect(replayed.url?.path == "/v1/grocery-lists/\(listId)/items/\(itemId)")
    }

    @Test func offlineItemUpdateReportsFailureWhenItCannotQueue() async throws {
        let offlineTransport = StubTransport { _ in throw URLError(.notConnectedToInternet) }
        let outbox = InMemoryOutboxStore()
        let repository = GroceryRepository(
            api: makeTestClient(offlineTransport),
            cache: InMemoryCacheStore(),
            outbox: outbox
        )
        let result = await repository.updateItem(
            listId: "list-1",
            itemId: "item-1",
            body: GroceryItemUpdateBody(version: 1, checked: true, quantity: .nan)
        )
        #expect(result.error?.code == .internalError)
        let queued = try await outbox.items()
        #expect(queued.isEmpty)
    }

    @Test func offlinePlannedWorkoutQueuesOutbox() async throws {
        let offlineTransport = StubTransport { _ in throw URLError(.notConnectedToInternet) }
        let outbox = InMemoryOutboxStore()
        let repository = TrainingRepository(
            api: makeTestClient(offlineTransport),
            cache: InMemoryCacheStore(),
            outbox: outbox
        )
        let result = await repository.updatePlannedWorkout(
            planId: "plan-1",
            workoutId: "workout-1",
            body: UpdatePlannedWorkoutBody(status: .done, completedWorkoutId: "w-2")
        )
        #expect(result.isOffline)
        let queued = try await outbox.items()
        #expect(queued.count == 1)
        #expect(queued.first?.path == "/v1/plans/plan-1/workouts/workout-1")
    }

    @Test func outboxStopsOfflineAndKeepsItems() async throws {
        let outbox = InMemoryOutboxStore(items: [
            OutboxItem(id: "one", method: "PATCH", path: "/v1/pantry/p1", body: Data("{}".utf8)),
            OutboxItem(id: "two", method: "PATCH", path: "/v1/pantry/p2", body: Data("{}".utf8))
        ])
        let transport = StubTransport { _ in throw URLError(.notConnectedToInternet) }
        let uploader = OutboxUploader(store: outbox, api: makeTestClient(transport))
        let result = await uploader.flush()
        #expect(result.sent == 0)
        #expect(result.remaining == 2)
        #expect(result.stoppedOffline)
        let keptItems = try await outbox.items()
        #expect(keptItems.count == 2)
    }

    @Test func outboxDropsPermanentErrorsAndRetriesTransientErrors() async throws {
        let notFound = Data(#"{"error":{"code":"not_found","message":"Gone"}}"#.utf8)
        let permanentOutbox = InMemoryOutboxStore(items: [
            OutboxItem(id: "one", method: "PATCH", path: "/v1/pantry/p1", body: Data("{}".utf8)),
            OutboxItem(id: "two", method: "PATCH", path: "/v1/pantry/p2", body: Data("{}".utf8))
        ])
        let permanentTransport = StubTransport { request in
            (notFound, try makeHTTPResponse(url: try requireURL(request), status: 404))
        }
        let permanentResult = await OutboxUploader(
            store: permanentOutbox,
            api: makeTestClient(permanentTransport)
        ).flush()
        #expect(permanentResult.sent == 0)
        #expect(permanentResult.remaining == 0)
        #expect(permanentResult.error?.code == .notFound)
        let permanentRemaining = try await permanentOutbox.items()
        #expect(permanentRemaining.isEmpty)

        let transientOutbox = InMemoryOutboxStore(items: [
            OutboxItem(id: "one", method: "PATCH", path: "/v1/pantry/p1", body: Data("{}".utf8))
        ])
        let busy = #"{"error":{"code":"feature_unavailable","message":"Busy"}}"#
        let transientTransport = StubTransport(status: 503, json: busy)
        let transientResult = await OutboxUploader(
            store: transientOutbox,
            api: makeTestClient(transientTransport)
        ).flush()
        #expect(transientResult.sent == 0)
        #expect(transientResult.remaining == 1)
        #expect(transientResult.error?.code == .featureUnavailable)
        let remaining = try #require(try await transientOutbox.items().first)
        #expect(remaining.attempts == 1)
    }

    @Test func inMemoryStoresRoundTrip() async throws {
        let tokenStore = InMemoryTokenStore()
        let tokens = AuthTokens(accessToken: "a", refreshToken: "r")
        try await tokenStore.saveTokens(tokens)
        let loadedTokens = try await tokenStore.loadTokens()
        #expect(loadedTokens == tokens)
        try await tokenStore.clearTokens()
        let clearedTokens = try await tokenStore.loadTokens()
        #expect(clearedTokens == nil)

        let cache = InMemoryCacheStore()
        let entry = CachedEntry(data: Data("x".utf8), fetchedAt: Date(timeIntervalSince1970: 50))
        try await cache.set(entry, forKey: "k")
        let loadedEntry = try await cache.entry(forKey: "k")
        #expect(loadedEntry == entry)
        try await cache.remove(forKey: "k")
        let removedEntry = try await cache.entry(forKey: "k")
        #expect(removedEntry == nil)

        let cursors = InMemoryCursorStore()
        let missingCursor = try await cursors.cursor(for: "health")
        #expect(missingCursor == nil)
        try await cursors.setCursor("cursor-1", for: "health")
        let savedCursor = try await cursors.cursor(for: "health")
        #expect(savedCursor == "cursor-1")
        try await cursors.setCursor(nil, for: "health")
        let clearedCursor = try await cursors.cursor(for: "health")
        #expect(clearedCursor == nil)

        let outbox = InMemoryOutboxStore()
        var item = OutboxItem(id: "a", method: "POST", path: "/v1/x", body: nil)
        try await outbox.enqueue(item)
        item.attempts = 2
        try await outbox.update(item)
        let storedItems = try await outbox.items()
        #expect(storedItems == [item])
        try await outbox.remove(id: "a")
        let remainingItems = try await outbox.items()
        #expect(remainingItems.isEmpty)
    }
}
