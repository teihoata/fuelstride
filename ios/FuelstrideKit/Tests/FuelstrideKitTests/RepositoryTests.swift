import Foundation
#if canImport(FoundationNetworking)
import FoundationNetworking
#endif
import Testing
@testable import FuelstrideKit

@Suite struct RepositoryTests {
    private let baseURL = testBaseURL()
    private let tokens = AuthTokens(accessToken: "access-1", refreshToken: "refresh-1")

    private func client(_ transport: StubTransport) -> APIClient {
        APIClient(baseURL: baseURL, transport: transport, tokenStore: InMemoryTokenStore(tokens: tokens))
    }

    private func collect<Value: Sendable>(_ stream: AsyncStream<Loadable<Value>>) async -> [Loadable<Value>] {
        var values: [Loadable<Value>] = []
        for await value in stream {
            values.append(value)
        }
        return values
    }

    @Test func accountReturnsCachedThenFresh() async throws {
        let freshData = try FixtureLoader.data(named: "get-me.response.json")
        let staleJSON = String(decoding: freshData, as: UTF8.self)
            .replacingOccurrences(of: "Alex Tane", with: "Stale Name")
        let stale = try StrictJSONDecoder().decode(MeResponse.self, from: Data(staleJSON.utf8))
        let cache = InMemoryCacheStore()
        let staleFetchedAt = Date(timeIntervalSince1970: 100)
        let freshFetchedAt = Date(timeIntervalSince1970: 200)
        try await cache.set(
            CachedEntry(data: try JSONEncoder().encode(stale), fetchedAt: staleFetchedAt),
            forKey: "account.me"
        )
        let transport = StubTransport { request in
            (freshData, try makeHTTPResponse(url: try requireURL(request), status: 200))
        }
        let repository = AccountRepository(api: client(transport), cache: cache, now: { freshFetchedAt })
        let states = await collect(repository.me())
        #expect(states.count == 3)
        if case .loading = states[0] {} else { Issue.record("Expected loading first") }
        if case .content(let cached, let isStale) = states[1] {
            #expect(cached.profile.displayName == "Stale Name")
            #expect(isStale)
        } else {
            Issue.record("Expected cached content second")
        }
        if case .content(let fresh, let isStale) = states[2] {
            #expect(fresh.profile.displayName == "Alex Tane")
            #expect(!isStale)
        } else {
            Issue.record("Expected fresh content third")
        }
        let entry = try #require(try await cache.entry(forKey: "account.me"))
        #expect(entry.fetchedAt == freshFetchedAt)
        let stored = try StrictJSONDecoder().decode(MeResponse.self, from: entry.data)
        #expect(stored.profile.displayName == "Alex Tane")
    }

    @Test func freshDataIsEmittedWithoutCache() async throws {
        let fixture = try FixtureLoader.data(named: "list-workouts.response.json")
        let transport = StubTransport { request in
            (fixture, try makeHTTPResponse(url: try requireURL(request), status: 200))
        }
        let cache = InMemoryCacheStore()
        let repository = TrainingRepository(
            api: client(transport),
            cache: cache,
            outbox: InMemoryOutboxStore()
        )
        let states = await collect(repository.workouts())
        #expect(states.count == 2)
        if case .content(let page, let isStale) = states[1] {
            #expect(page.items.count == 1)
            #expect(page.items.first?.source == .garmin)
            #expect(!isStale)
        } else {
            Issue.record("Expected fresh content")
        }
    }

    @Test func emptyCollectionEmitsEmpty() async throws {
        let transport = StubTransport(json: #"{"items":[],"nextCursor":null}"#)
        let repository = TrainingRepository(
            api: client(transport),
            cache: InMemoryCacheStore(),
            outbox: InMemoryOutboxStore()
        )
        let states = await collect(repository.goals())
        #expect(states.count == 2)
        if case .empty = states[1] {} else { Issue.record("Expected empty state") }
    }

    @Test func offlineWithoutCacheEmitsOfflineError() async throws {
        let transport = StubTransport { _ in throw URLError(.notConnectedToInternet) }
        let repository = AccountRepository(api: client(transport), cache: InMemoryCacheStore())
        let states = await collect(repository.me())
        #expect(states.count == 2)
        if case .error(let error) = states[1] {
            #expect(error == .offline)
        } else {
            Issue.record("Expected offline error")
        }
    }

    @Test func offlineWithCacheKeepsStaleContent() async throws {
        let fixture = try FixtureLoader.data(named: "get-me.response.json")
        let cached = try StrictJSONDecoder().decode(MeResponse.self, from: fixture)
        let cache = InMemoryCacheStore()
        try await cache.set(
            CachedEntry(data: try JSONEncoder().encode(cached), fetchedAt: Date(timeIntervalSince1970: 100)),
            forKey: "account.me"
        )
        let transport = StubTransport { _ in throw URLError(.networkConnectionLost) }
        let repository = AccountRepository(api: client(transport), cache: cache)
        let states = await collect(repository.me())
        #expect(states.count == 2)
        if case .content(_, let isStale) = states[1] {
            #expect(isStale)
        } else {
            Issue.record("Expected stale content")
        }
    }

    @Test func apiErrorWithoutCacheEmitsAPIError() async throws {
        let errorBody = Data(#"{"error":{"code":"not_found","message":"No plan"}}"#.utf8)
        let transport = StubTransport { request in
            (errorBody, try makeHTTPResponse(url: try requireURL(request), status: 404))
        }
        let repository = TrainingRepository(
            api: client(transport),
            cache: InMemoryCacheStore(),
            outbox: InMemoryOutboxStore()
        )
        let states = await collect(repository.activePlan())
        #expect(states.count == 2)
        if case .error(.api(let error)) = states[1] {
            #expect(error.code == .notFound)
        } else {
            Issue.record("Expected API error")
        }
    }

    @Test func everyAreaRepositoryLoadsItsFixture() async throws {
        let fixtures: [(String, String)] = [
            ("get-daily.response.json", "/v1/daily"),
            ("get-training-insights.response.json", "/v1/insights/training"),
            ("get-active-plan.response.json", "/v1/plans/active"),
            ("get-nutrition-targets.response.json", "/v1/nutrition/targets"),
            ("get-current-meal-plan.response.json", "/v1/meal-plans/current"),
            ("get-recipe.response.json", "/v1/recipes/01936c8e-1c2a-7000-8000-000000000008"),
            ("get-grocery-list.response.json", "/v1/grocery-lists/01936c8e-1c2a-7000-8000-000000000010"),
            ("get-grocery-estimate.response.json", "/v1/grocery-lists/01936c8e-1c2a-7000-8000-000000000010/estimate"),
            ("list-pantry.response.json", "/v1/pantry"),
            ("list-retailers.response.json", "/v1/retailers"),
            ("get-coach-thread.response.json", "/v1/coach/threads/01936c8e-1c2a-7000-8000-000000000022"),
            ("list-proposals.response.json", "/v1/proposals"),
            ("list-connections.response.json", "/v1/connections"),
        ]
        let byPath = Dictionary(uniqueKeysWithValues: fixtures.map { ($1, $0) })
        let transport = StubTransport { request in
            let url = try requireURL(request)
            guard let file = byPath[url.path] else {
                throw URLError(.badURL)
            }
            return (try FixtureLoader.data(named: file), try makeHTTPResponse(url: url, status: 200))
        }
        let api = client(transport)
        let cache = InMemoryCacheStore()
        let outbox = InMemoryOutboxStore()
        let training = TrainingRepository(api: api, cache: cache, outbox: outbox)
        let nutrition = NutritionRepository(api: api, cache: cache)
        let grocery = GroceryRepository(api: api, cache: cache, outbox: outbox)
        let coach = CoachRepository(api: api, cache: cache)
        let connections = ConnectionsRepository(api: api, cache: cache)

        let daily = await collect(training.daily(from: "2026-12-20", to: "2026-12-20"))
        #expect(hasContent(daily))
        let insights = await collect(training.insights())
        #expect(hasContent(insights))
        let plan = await collect(training.activePlan())
        #expect(hasContent(plan))
        let targets = await collect(nutrition.targets(from: "2026-12-21", to: "2026-12-21"))
        #expect(hasContent(targets))
        let mealPlan = await collect(nutrition.currentMealPlan())
        #expect(hasContent(mealPlan))
        let recipe = await collect(nutrition.recipe(id: "01936c8e-1c2a-7000-8000-000000000008"))
        #expect(hasContent(recipe))
        let listId = "01936c8e-1c2a-7000-8000-000000000010"
        let list = await collect(grocery.list(id: listId))
        #expect(hasContent(list))
        let estimate = await collect(grocery.estimate(listId: listId))
        #expect(hasContent(estimate))
        let pantry = await collect(grocery.pantry())
        #expect(hasContent(pantry))
        let retailers = await collect(grocery.retailers())
        #expect(hasContent(retailers))
        let thread = await collect(coach.thread(id: "01936c8e-1c2a-7000-8000-000000000022"))
        #expect(hasContent(thread))
        let proposals = await collect(coach.proposals())
        #expect(hasContent(proposals))
        let connectionList = await collect(connections.connections())
        #expect(hasContent(connectionList))
    }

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
            api: client(offlineTransport),
            cache: cache,
            outbox: outbox
        )
        let result = await offlineRepository.updateItem(
            listId: listId,
            itemId: itemId,
            body: GroceryItemUpdateBody(checked: true)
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
            api: client(onlineTransport),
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

    @Test func offlinePlannedWorkoutQueuesOutbox() async throws {
        let offlineTransport = StubTransport { _ in throw URLError(.notConnectedToInternet) }
        let outbox = InMemoryOutboxStore()
        let repository = TrainingRepository(
            api: client(offlineTransport),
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
            OutboxItem(id: "two", method: "PATCH", path: "/v1/pantry/p2", body: Data("{}".utf8)),
        ])
        let transport = StubTransport { _ in throw URLError(.notConnectedToInternet) }
        let uploader = OutboxUploader(store: outbox, api: client(transport))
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
            OutboxItem(id: "two", method: "PATCH", path: "/v1/pantry/p2", body: Data("{}".utf8)),
        ])
        let permanentTransport = StubTransport { request in
            (notFound, try makeHTTPResponse(url: try requireURL(request), status: 404))
        }
        let permanentResult = await OutboxUploader(
            store: permanentOutbox,
            api: client(permanentTransport)
        ).flush()
        #expect(permanentResult.sent == 0)
        #expect(permanentResult.remaining == 0)
        #expect(permanentResult.error?.code == .notFound)
        let permanentRemaining = try await permanentOutbox.items()
        #expect(permanentRemaining.isEmpty)

        let transientOutbox = InMemoryOutboxStore(items: [
            OutboxItem(id: "one", method: "PATCH", path: "/v1/pantry/p1", body: Data("{}".utf8)),
        ])
        let busy = #"{"error":{"code":"feature_unavailable","message":"Busy"}}"#
        let transientTransport = StubTransport(status: 503, json: busy)
        let transientResult = await OutboxUploader(
            store: transientOutbox,
            api: client(transientTransport)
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

private func hasContent<Value: Sendable>(_ states: [Loadable<Value>]) -> Bool {
    states.contains { state in
        if case .content = state { return true }
        return false
    }
}
