import Foundation
#if canImport(FoundationNetworking)
import FoundationNetworking
#endif
import Testing
@testable import FuelstrideKit

/// Stopping a plan must leave nothing saved that would show it again.
@Suite struct StopPlanTests {
    private static let planKeys = [
        "training.plan.active", "training.plan.abc", "nutrition.targets.x", "coach.proposals.y"
    ]

    private func cache() async throws -> InMemoryCacheStore {
        let cache = InMemoryCacheStore()
        let entry = CachedEntry(data: Data("{}".utf8), fetchedAt: Date(timeIntervalSince1970: 100))
        for key in Self.planKeys + ["training.workouts.z"] {
            try await cache.set(entry, forKey: key)
        }
        return cache
    }

    private func repository(_ transport: StubTransport, cache: InMemoryCacheStore) -> TrainingRepository {
        let tokens = AuthTokens(accessToken: "access-1", refreshToken: "refresh-1")
        let api = APIClient(
            baseURL: testBaseURL(),
            transport: transport,
            tokenStore: InMemoryTokenStore(tokens: tokens)
        )
        return TrainingRepository(api: api, cache: cache, outbox: InMemoryOutboxStore())
    }

    @Test func stoppingDropsEverythingSavedAboutThePlan() async throws {
        let cache = try await cache()
        let repository = repository(StubTransport(status: 200, json: #"{"ok":true}"#), cache: cache)
        #expect(await repository.stopPlan(id: "abc").value != nil)
        let left = try await cache.allEntries().keys.sorted()
        #expect(left == ["training.workouts.z"])
    }

    @Test func stoppingOfflineKeepsThePlanAndQueuesNothing() async throws {
        let cache = try await cache()
        let transport = StubTransport { _ in throw URLError(.notConnectedToInternet) }
        let repository = repository(transport, cache: cache)
        #expect(await repository.stopPlan(id: "abc").isOffline)
        #expect(try await cache.allEntries().count == Self.planKeys.count + 1)
        #expect(try await repository.outbox.items().isEmpty)
    }
}
