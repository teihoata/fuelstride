import Foundation
#if canImport(FoundationNetworking)
import FoundationNetworking
#endif
import Testing
@testable import FuelstrideKit

@Suite struct RepositoryTests {
    @Test func accountReturnsCachedThenFresh() async throws {
        let freshData = try FixtureLoader.data(named: "get-me.response.json")
        let freshJSON = String(bytes: freshData, encoding: .utf8) ?? ""
        let staleJSON = freshJSON.replacingOccurrences(of: "Alex Tane", with: "Stale Name")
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
        let repository = AccountRepository(api: makeTestClient(transport), cache: cache) { freshFetchedAt }
        let states = await collectStates(repository.me())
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
            api: makeTestClient(transport),
            cache: cache,
            outbox: InMemoryOutboxStore()
        )
        let states = await collectStates(repository.workouts())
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
            api: makeTestClient(transport),
            cache: InMemoryCacheStore(),
            outbox: InMemoryOutboxStore()
        )
        let states = await collectStates(repository.goals())
        #expect(states.count == 2)
        if case .empty = states[1] {} else { Issue.record("Expected empty state") }
    }

    @Test func offlineWithoutCacheEmitsOfflineError() async throws {
        let transport = StubTransport { _ in throw URLError(.notConnectedToInternet) }
        let repository = AccountRepository(api: makeTestClient(transport), cache: InMemoryCacheStore())
        let states = await collectStates(repository.me())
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
        let repository = AccountRepository(api: makeTestClient(transport), cache: cache)
        let states = await collectStates(repository.me())
        #expect(states.count == 3)
        #expect(states.last == .refreshFailed(.offline))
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
            api: makeTestClient(transport),
            cache: InMemoryCacheStore(),
            outbox: InMemoryOutboxStore()
        )
        let states = await collectStates(repository.activePlan())
        #expect(states.count == 2)
        if case .error(.api(let error)) = states[1] {
            #expect(error.code == .notFound)
        } else {
            Issue.record("Expected API error")
        }
    }

    @Test func theRefuelGuidanceLoadsItsFixture() async throws {
        let fixture = try FixtureLoader.data(named: "get-refuel.response.json")
        let transport = StubTransport { request in
            #expect(request.url?.path == "/v1/nutrition/refuel")
            return (fixture, try makeHTTPResponse(url: try requireURL(request), status: 200))
        }
        let repository = NutritionRepository(
            api: makeTestClient(transport),
            cache: InMemoryCacheStore()
        )
        #expect(hasContent(await collectStates(repository.refuel())))
    }

    @Test func theWeeklyReviewLoadsItsFixtureForTheWeekAskedFor() async throws {
        let fixture = try FixtureLoader.data(named: "get-weekly-review.response.json")
        let transport = StubTransport { request in
            #expect(request.url?.path == "/v1/insights/weekly-review")
            #expect(request.url?.query == "weekStart=2026-12-14")
            return (fixture, try makeHTTPResponse(url: try requireURL(request), status: 200))
        }
        let repository = TrainingRepository(
            api: makeTestClient(transport),
            cache: InMemoryCacheStore(),
            outbox: InMemoryOutboxStore()
        )
        #expect(hasContent(await collectStates(repository.weeklyReview(weekStart: "2026-12-14"))))
    }

    @Test func fitnessTrendLoadsItsFixture() async throws {
        let transport = StubTransport { request in
            let data = try FixtureLoader.data(named: "get-fitness-trend.response.json")
            return (data, try makeHTTPResponse(url: try requireURL(request), status: 200))
        }
        let repository = TrainingRepository(
            api: makeTestClient(transport),
            cache: InMemoryCacheStore(),
            outbox: InMemoryOutboxStore()
        )
        #expect(hasContent(await collectStates(repository.fitnessTrend(from: "2026-12-20", to: "2026-12-20"))))
    }

    @Test func everyAreaRepositoryLoadsItsFixture() async throws {
        let fixtures: [(String, String)] = [
            ("get-daily.response.json", "/v1/daily"),
            ("get-training-insights.response.json", "/v1/insights/training"),
            ("get-active-plan.response.json", "/v1/plans/active"),
            ("get-nutrition-targets.response.json", "/v1/nutrition/targets"),
            ("get-current-meal-plan.response.json", "/v1/meal-plans/current"),
            ("get-next-meal-plan.response.json", "/v1/meal-plans/next"),
            ("get-recipe.response.json", "/v1/recipes/01936c8e-1c2a-7000-8000-000000000008"),
            ("get-grocery-list.response.json", "/v1/grocery-lists/01936c8e-1c2a-7000-8000-000000000010"),
            ("get-grocery-estimate.response.json", "/v1/grocery-lists/01936c8e-1c2a-7000-8000-000000000010/estimate"),
            ("list-pantry.response.json", "/v1/pantry"),
            ("list-retailers.response.json", "/v1/retailers"),
            ("get-coach-thread.response.json", "/v1/coach/threads/01936c8e-1c2a-7000-8000-000000000022"),
            ("list-proposals.response.json", "/v1/proposals"),
            ("list-connections.response.json", "/v1/connections")
        ]
        let byPath = Dictionary(uniqueKeysWithValues: fixtures.map { ($1, $0) })
        let transport = StubTransport { request in
            let url = try requireURL(request)
            guard let file = byPath[url.path] else {
                throw URLError(.badURL)
            }
            return (try FixtureLoader.data(named: file), try makeHTTPResponse(url: url, status: 200))
        }
        let api = makeTestClient(transport)
        let cache = InMemoryCacheStore()
        let outbox = InMemoryOutboxStore()
        let training = TrainingRepository(api: api, cache: cache, outbox: outbox)
        let nutrition = NutritionRepository(api: api, cache: cache)
        let grocery = GroceryRepository(api: api, cache: cache, outbox: outbox)
        let coach = CoachRepository(api: api, cache: cache)
        let connections = ConnectionsRepository(api: api, cache: cache)

        let daily = await collectStates(training.daily(from: "2026-12-20", to: "2026-12-20"))
        #expect(hasContent(daily))
        let insights = await collectStates(training.insights())
        #expect(hasContent(insights))
        let plan = await collectStates(training.activePlan())
        #expect(hasContent(plan))
        let targets = await collectStates(nutrition.targets(from: "2026-12-21", to: "2026-12-21"))
        #expect(hasContent(targets))
        let mealPlan = await collectStates(nutrition.currentMealPlan())
        #expect(hasContent(mealPlan))
        #expect(hasContent(await collectStates(nutrition.nextMealPlan())))
        let recipe = await collectStates(nutrition.recipe(id: "01936c8e-1c2a-7000-8000-000000000008"))
        #expect(hasContent(recipe))
        let listId = "01936c8e-1c2a-7000-8000-000000000010"
        let list = await collectStates(grocery.list(id: listId))
        #expect(hasContent(list))
        let estimate = await collectStates(grocery.estimate(listId: listId))
        #expect(hasContent(estimate))
        let pantry = await collectStates(grocery.pantry())
        #expect(hasContent(pantry))
        let retailers = await collectStates(grocery.retailers())
        #expect(hasContent(retailers))
        let thread = await collectStates(coach.thread(id: "01936c8e-1c2a-7000-8000-000000000022"))
        #expect(hasContent(thread))
        let proposals = await collectStates(coach.proposals())
        #expect(hasContent(proposals))
        let connectionList = await collectStates(connections.connections())
        #expect(hasContent(connectionList))
    }
}
