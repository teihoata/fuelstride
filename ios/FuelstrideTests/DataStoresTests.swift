import Foundation
import Testing
@testable import Fuelstride
@testable import FuelstrideKit

@Suite struct DataStoresTests {
    @Test @MainActor func swiftDataCacheStoreRoundTrips() async throws {
        let stores = try AppDataStores.make(inMemory: true)
        let cache = stores.cache
        let entry = CachedEntry(data: Data("cached".utf8), fetchedAt: Date(timeIntervalSince1970: 100))
        try await cache.set(entry, forKey: "account.me")
        let loaded = try await cache.entry(forKey: "account.me")
        #expect(loaded == entry)
        let updated = CachedEntry(data: Data("fresh".utf8), fetchedAt: Date(timeIntervalSince1970: 200))
        try await cache.set(updated, forKey: "account.me")
        let replaced = try await cache.entry(forKey: "account.me")
        #expect(replaced == updated)
        try await cache.remove(forKey: "account.me")
        let removed = try await cache.entry(forKey: "account.me")
        #expect(removed == nil)
    }

    @Test @MainActor func swiftDataOutboxStoreQueuesAndUpdates() async throws {
        let stores = try AppDataStores.make(inMemory: true)
        let outbox = stores.outbox
        let first = OutboxItem(
            id: "a",
            method: "PATCH",
            path: "/v1/grocery-lists/l/items/i",
            body: Data("{}".utf8),
            createdAt: Date(timeIntervalSince1970: 10)
        )
        let second = OutboxItem(
            id: "b",
            method: "PATCH",
            path: "/v1/plans/p/workouts/w",
            body: nil,
            createdAt: Date(timeIntervalSince1970: 20)
        )
        try await outbox.enqueue(second)
        try await outbox.enqueue(first)
        let queued = try await outbox.items()
        #expect(queued.map(\.id) == ["a", "b"])
        var updated = first
        updated.attempts = 2
        try await outbox.update(updated)
        let fetched = try await outbox.items()
        #expect(fetched.first?.attempts == 2)
        try await outbox.remove(id: "a")
        let remaining = try await outbox.items()
        #expect(remaining.map(\.id) == ["b"])
    }

    @Test @MainActor func swiftDataCursorStoreSavesAndClears() async throws {
        let stores = try AppDataStores.make(inMemory: true)
        let cursors = stores.cursors
        let empty = try await cursors.cursor(for: "health")
        #expect(empty == nil)
        try await cursors.setCursor("cursor-1", for: "health")
        let saved = try await cursors.cursor(for: "health")
        #expect(saved == "cursor-1")
        try await cursors.setCursor("cursor-2", for: "health")
        let advanced = try await cursors.cursor(for: "health")
        #expect(advanced == "cursor-2")
        try await cursors.setCursor(nil, for: "health")
        let cleared = try await cursors.cursor(for: "health")
        #expect(cleared == nil)
    }

    @Test func keychainTokenStoreRoundTrips() async throws {
        let store = KeychainTokenStore(
            service: "nz.fuelstride.app.tests.\(UUID().uuidString)",
            account: "session"
        )
        try await store.clearTokens()
        let initial = try await store.loadTokens()
        #expect(initial == nil)
        let tokens = AuthTokens(accessToken: "access", refreshToken: "refresh")
        try await store.saveTokens(tokens)
        let loaded = try await store.loadTokens()
        #expect(loaded == tokens)
        let rotated = AuthTokens(accessToken: "access-2", refreshToken: "refresh-2")
        try await store.saveTokens(rotated)
        let updated = try await store.loadTokens()
        #expect(updated == rotated)
        try await store.clearTokens()
        let cleared = try await store.loadTokens()
        #expect(cleared == nil)
    }
}
