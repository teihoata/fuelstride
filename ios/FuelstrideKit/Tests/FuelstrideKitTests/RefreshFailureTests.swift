import Foundation
#if canImport(FoundationNetworking)
import FoundationNetworking
#endif
import Testing
@testable import FuelstrideKit

/// What a repository stream says when there is a saved value and the refresh does not work.
@Suite struct RefreshFailureTests {
    private static let key = "training.plan.active"

    private func cacheWithPlan() async throws -> (InMemoryCacheStore, TrainingPlan) {
        let fixture = try FixtureLoader.data(named: "get-active-plan.response.json")
        let plan = try StrictJSONDecoder().decode(TrainingPlan.self, from: fixture)
        let cache = InMemoryCacheStore()
        let entry = CachedEntry(data: try JSONEncoder().encode(plan), fetchedAt: Date(timeIntervalSince1970: 100))
        try await cache.set(entry, forKey: Self.key)
        return (cache, plan)
    }

    private func states(
        _ transport: StubTransport,
        cache: InMemoryCacheStore,
        tokens: AuthTokens = AuthTokens(accessToken: "access-1", refreshToken: "refresh-1"),
        connected: Bool = false,
        log: FailureLog = FailureLog()
    ) async -> [Loadable<TrainingPlan>] {
        let api = APIClient(
            baseURL: testBaseURL(),
            transport: transport,
            tokenStore: InMemoryTokenStore(tokens: tokens),
            hasConnection: { connected },
            onFailure: { log.add($0) }
        )
        let repository = TrainingRepository(api: api, cache: cache, outbox: InMemoryOutboxStore())
        return await collectStates(repository.activePlan())
    }

    @Test func notFoundRemovesTheSavedValueAndSaysSo() async throws {
        let (cache, plan) = try await cacheWithPlan()
        let transport = StubTransport(status: 404, json: #"{"error":{"code":"not_found","message":"No plan"}}"#)
        let states = await states(transport, cache: cache)
        #expect(states == [
            .loading,
            .content(plan, isStale: true),
            .error(.api(APIError(code: .notFound, message: "No plan", statusCode: 404)))
        ])
        #expect(try await cache.entry(forKey: Self.key) == nil)
    }

    @Test func serverErrorKeepsTheSavedValueAndReportsTheFailure() async throws {
        let (cache, plan) = try await cacheWithPlan()
        let transport = StubTransport(status: 500, json: #"{"error":{"code":"internal_error","message":"Broke"}}"#)
        let states = await states(transport, cache: cache)
        #expect(states == [
            .loading,
            .content(plan, isStale: true),
            .refreshFailed(.api(APIError(code: .internalError, message: "Broke", statusCode: 500)))
        ])
        #expect(try await cache.entry(forKey: Self.key) != nil)
    }

    @Test func unreadableBodyIsNotCalledOffline() async throws {
        let (cache, _) = try await cacheWithPlan()
        let states = await states(StubTransport(json: "<html>"), cache: cache)
        guard case .refreshFailed(.api(let error)) = states.last else {
            Issue.record("Expected a failed refresh, got \(states)")
            return
        }
        #expect(error.code == .internalError)
        #expect(try await cache.entry(forKey: Self.key) != nil)
    }

    @Test func noConnectionIsOffline() async throws {
        let (cache, plan) = try await cacheWithPlan()
        let transport = StubTransport { _ in throw URLError(.notConnectedToInternet) }
        let states = await states(transport, cache: cache)
        #expect(states == [.loading, .content(plan, isStale: true), .refreshFailed(.offline)])
    }

    @Test func unreachableServerWithAConnectionIsNotOffline() async throws {
        let (cache, _) = try await cacheWithPlan()
        let transport = StubTransport { _ in throw URLError(.cannotConnectToHost) }
        let states = await states(transport, cache: cache, connected: true)
        guard case .refreshFailed(.api(let error)) = states.last else {
            Issue.record("Expected a failed refresh, got \(states)")
            return
        }
        #expect(error.code == .upstreamError)
    }

    @Test func successReplacesTheSavedValue() async throws {
        let (cache, plan) = try await cacheWithPlan()
        let fixture = try FixtureLoader.data(named: "get-active-plan.response.json")
        let transport = StubTransport { request in
            (fixture, try makeHTTPResponse(url: try requireURL(request), status: 200))
        }
        let states = await states(transport, cache: cache)
        #expect(states == [.loading, .content(plan, isStale: true), .content(plan, isStale: false)])
    }

    @Test func expiredSessionKeepsTheSavedValueAndReportsTheFailure() async throws {
        let (cache, _) = try await cacheWithPlan()
        let transport = StubTransport(status: 401, json: #"{"error":{"code":"unauthorized","message":"Expired"}}"#)
        let states = await states(transport, cache: cache)
        guard case .refreshFailed(.api(let error)) = states.last else {
            Issue.record("Expected a failed refresh, got \(states)")
            return
        }
        #expect(error.code == .unauthorized)
        #expect(RefreshCopy.message(for: .api(error)) == "Your sign-in has expired. Showing saved data.")
    }

    @Test func failedRequestIsLoggedWithoutIdentifiersOrMessages() async throws {
        let log = FailureLog()
        let (cache, _) = try await cacheWithPlan()
        let transport = StubTransport(status: 500, json: #"{"error":{"code":"internal_error","message":"Alex"}}"#)
        _ = await states(transport, cache: cache, log: log)
        #expect(log.lines == ["GET /v1/plans/active failed: internal_error, HTTP 500"])
        let failure = RequestFailure(
            method: "GET",
            path: "/v1/recipes/01936c8e-1c2a-7000-8000-000000000008",
            code: "no response",
            status: nil
        )
        #expect(failure.description == "GET /v1/recipes/:id failed: no response")
    }

    @Test func copyOnlySaysOfflineWhenOffline() {
        #expect(RefreshCopy.message(for: .offline) == "You're offline. Showing saved data.")
        let server = LoadError.api(APIError(code: .internalError, message: "Broke"))
        #expect(RefreshCopy.message(for: server) == "Couldn't refresh. Showing saved data.")
    }

    @Test func trackerClearsAFailureOnceThatStreamLoads() {
        var tracker = RefreshTracker()
        let server = LoadError.api(APIError(code: .internalError, message: "Broke"))
        let plan = tracker.record("plan", Loadable<Int>.refreshFailed(server))
        let workouts = tracker.record("workouts", Loadable<Int>.refreshFailed(.offline))
        #expect(plan && workouts)
        #expect(tracker.failure == .offline)
        tracker.record("workouts", Loadable<Int>.content(1, isStale: false))
        #expect(tracker.failure == server)
        tracker.record("plan", Loadable<Int>.empty)
        #expect(tracker.failure == nil)
    }
}

private final class FailureLog: @unchecked Sendable {
    private let lock = NSLock()
    private var recorded: [String] = []

    var lines: [String] {
        lock.lock()
        defer { lock.unlock() }
        return recorded
    }

    func add(_ failure: RequestFailure) {
        lock.lock()
        recorded.append(failure.description)
        lock.unlock()
    }
}
