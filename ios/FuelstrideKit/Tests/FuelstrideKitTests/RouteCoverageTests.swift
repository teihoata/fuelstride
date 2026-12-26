import Foundation
#if canImport(FoundationNetworking)
import FoundationNetworking
#endif
import Testing
@testable import FuelstrideKit

private struct RouteCase: Sendable {
    let name: String
    let method: String
    let path: String
    let call: @Sendable (APIClient) async throws -> Bool
}

private let goalId = "01936c8e-1c2a-7000-8000-000000000002"
private let planId = "01936c8e-1c2a-7000-8000-000000000006"
private let workoutId = "01936c8e-1c2a-7000-8000-000000000007"
private let listId = "01936c8e-1c2a-7000-8000-000000000010"
private let itemId = "01936c8e-1c2a-7000-8000-000000000011"
private let recipeId = "01936c8e-1c2a-7000-8000-000000000008"
private let threadId = "01936c8e-1c2a-7000-8000-000000000022"
private let proposalId = "01936c8e-1c2a-7000-8000-000000000014"
private let tokenId = "01936c8e-1c2a-7000-8000-000000000024"
private let jobId = "01936c8e-1c2a-7000-8000-000000000030"
private let pantryId = "01936c8e-1c2a-7000-8000-000000000012"
private let genericId = "01936c8e-1c2a-7000-8000-000000000001"

private let routeCases: [RouteCase] = [
    RouteCase(name: "request-otp", method: "POST", path: "/v1/auth/otp/request") { client in
        await client.requestOtp(email: "alex.tane@example.test").value != nil
    },
    RouteCase(name: "verify-otp", method: "POST", path: "/v1/auth/otp/verify") { client in
        await client.verifyOtp(email: "alex.tane@example.test", code: "482913").value != nil
    },
    RouteCase(name: "get-sign-in-methods", method: "GET", path: "/v1/auth/methods") { client in
        await client.getSignInMethods().value != nil
    },
    RouteCase(name: "start-google-sign-in", method: "POST", path: "/v1/auth/google/start") { client in
        await client.startGoogleSignIn(codeChallenge: "E9Melhoa2OwvFrEMTJguCHaoeK1t8URWbuGJSstw-cM").value != nil
    },
    RouteCase(name: "complete-google-sign-in", method: "POST", path: "/v1/auth/google/complete") { client in
        await client.completeGoogleSignIn(
            code: "one-time-code-example",
            codeVerifier: "dBjftJeZ4CVP-mB92K27uhbUJU1p1r_wW1gFWFOEjXk"
        ).value != nil
    },
    RouteCase(name: "refresh-token", method: "POST", path: "/v1/auth/refresh") { client in
        await client.refreshToken(refreshToken: "refresh-token-example").value != nil
    },
    RouteCase(name: "logout", method: "POST", path: "/v1/auth/logout") { client in
        await client.logout(refreshToken: "refresh-token-example").value != nil
    },
    RouteCase(name: "get-me", method: "GET", path: "/v1/me") { client in
        await client.getMe().value != nil
    },
    RouteCase(name: "update-me", method: "PATCH", path: "/v1/me") { client in
        await client.updateMe(UpdateMeBody(displayName: "Alex Tane", energyUnit: .kJ)).value != nil
    },
    RouteCase(name: "get-consent", method: "GET", path: "/v1/me/consent") { client in
        await client.getConsent().value != nil
    },
    RouteCase(name: "update-consent", method: "PUT", path: "/v1/me/consent") { client in
        await client.updateConsent(UpdateConsentBody(aiProcessing: true, aiSources: [.appleHealth])).value != nil
    },
    RouteCase(name: "export-account", method: "GET", path: "/v1/me/export") { client in
        await client.exportAccount().value != nil
    },
    RouteCase(name: "delete-account", method: "DELETE", path: "/v1/me") { client in
        await client.deleteAccount().value != nil
    },
    RouteCase(name: "get-ai-settings", method: "GET", path: "/v1/settings/ai") { client in
        await client.getAiSettings().value != nil
    },
    RouteCase(name: "update-ai-settings", method: "PUT", path: "/v1/settings/ai") { client in
        await client.updateAiSettings(
            UpdateAiSettingsBody(provider: .gemini, apiKey: "example-gemini-key-WXYZ")
        ).value != nil
    },
    RouteCase(name: "delete-ai-settings", method: "DELETE", path: "/v1/settings/ai") { client in
        await client.deleteAiSettings().value != nil
    },
    RouteCase(name: "list-goals", method: "GET", path: "/v1/goals") { client in
        await client.listGoals(query: GoalListQuery(limit: 20)).value != nil
    },
    RouteCase(name: "current-goal", method: "GET", path: "/v1/goals/current") { client in
        await client.currentGoal().value != nil
    },
    RouteCase(name: "create-goal", method: "POST", path: "/v1/goals") { client in
        let body = GoalCreateBody(
            kind: .event,
            title: "Auckland Half Marathon",
            sport: .run,
            availability: GoalAvailability(daysPerWeek: 4, minutesPerDay: [45, 0, 60, 0, 45, 90, 0]),
            constraints: []
        )
        return await client.createGoal(body).value != nil
    },
    RouteCase(name: "update-goal", method: "PATCH", path: "/v1/goals/:id") { client in
        await client.updateGoal(id: goalId, GoalUpdateBody(status: .achieved)).value != nil
    },
    RouteCase(name: "delete-goal", method: "DELETE", path: "/v1/goals/:id") { client in
        await client.deleteGoal(id: goalId).value != nil
    },
    RouteCase(name: "ingest-batch", method: "POST", path: "/v1/ingest/batch") { client in
        await client.ingestBatch(IngestBatchBody(workouts: [])).value != nil
    },
    RouteCase(name: "import-file", method: "POST", path: "/v1/imports/file") { client in
        let body = ImportFileBody(filename: "garmin.fit", format: .fit, contentBase64: "AAA=")
        return await client.importFile(body).value != nil
    },
    RouteCase(name: "list-workouts", method: "GET", path: "/v1/workouts") { client in
        await client.listWorkouts(query: WorkoutListQuery(limit: 50)).value != nil
    },
    RouteCase(name: "get-workout", method: "GET", path: "/v1/workouts/:id") { client in
        await client.getWorkout(id: "01936c8e-1c2a-7000-8000-000000000003").value != nil
    },
    RouteCase(name: "get-daily", method: "GET", path: "/v1/daily") { client in
        await client.getDaily(from: "2026-12-20", to: "2026-12-20").value != nil
    },
    RouteCase(name: "get-training-insights", method: "GET", path: "/v1/insights/training") { client in
        await client.getTrainingInsights().value != nil
    },
    RouteCase(name: "get-fitness-trend", method: "GET", path: "/v1/insights/fitness") { client in
        await client.getFitnessTrend(from: "2026-12-20", to: "2026-12-20").value != nil
    },
    RouteCase(name: "get-weekly-review", method: "GET", path: "/v1/insights/weekly-review") { client in
        await client.getWeeklyReview(weekStart: "2026-12-14").value != nil
    },
    RouteCase(name: "list-connections", method: "GET", path: "/v1/connections") { client in
        await client.listConnections().value != nil
    },
    RouteCase(name: "start-connection", method: "POST", path: "/v1/connections/:provider/start") { client in
        await client.startConnection(provider: .oura).value != nil
    },
    RouteCase(name: "connection-callback", method: "GET", path: "/v1/connections/:provider/callback") { client in
        await client.connectionCallback(provider: .oura, code: "code", state: "state").value != nil
    },
    RouteCase(name: "set-connection-key", method: "PUT", path: "/v1/connections/:provider/key") { client in
        await client.setConnectionKey(provider: .garmin, ConnectionKeyBody(apiKey: "example-key")).value != nil
    },
    RouteCase(name: "delete-connection", method: "DELETE", path: "/v1/connections/:provider") { client in
        await client.deleteConnection(provider: .oura).value != nil
    },
    RouteCase(name: "provider-webhook", method: "POST", path: "/v1/webhooks/:provider") { client in
        await client.providerWebhook(provider: .oura, body: ["event": .string("sleep.updated")]).value != nil
    },
    RouteCase(name: "generate-training-plan", method: "POST", path: "/v1/plans/generate") { client in
        await client.generateTrainingPlan(goalId: goalId).value != nil
    },
    RouteCase(name: "get-active-plan", method: "GET", path: "/v1/plans/active") { client in
        await client.getActivePlan().value != nil
    },
    RouteCase(name: "get-training-plan", method: "GET", path: "/v1/plans/:id") { client in
        await client.getTrainingPlan(id: planId).value != nil
    },
    RouteCase(name: "stop-training-plan", method: "POST", path: "/v1/plans/:id/stop") { client in
        await client.stopTrainingPlan(id: planId).value != nil
    },
    RouteCase(
        name: "get-planned-workout-move-options",
        method: "GET",
        path: "/v1/plans/:id/workouts/:workoutId/move-options"
    ) { client in
        await client.getPlannedWorkoutMoveOptions(planId: planId, workoutId: workoutId).value != nil
    },
    RouteCase(name: "update-planned-workout", method: "PATCH", path: "/v1/plans/:id/workouts/:workoutId") { client in
        let body = UpdatePlannedWorkoutBody(status: .done)
        return await client.updatePlannedWorkout(planId: planId, workoutId: workoutId, body: body).value != nil
    },
    RouteCase(name: "get-nutrition-targets", method: "GET", path: "/v1/nutrition/targets") { client in
        await client.getNutritionTargets(from: "2026-12-21", to: "2026-12-21").value != nil
    },
    RouteCase(name: "generate-meal-plan", method: "POST", path: "/v1/meal-plans/generate") { client in
        await client.generateMealPlan(weekStart: "2026-12-21").value != nil
    },
    RouteCase(name: "get-current-meal-plan", method: "GET", path: "/v1/meal-plans/current") { client in
        await client.getCurrentMealPlan().value != nil
    },
    RouteCase(name: "get-refuel", method: "GET", path: "/v1/nutrition/refuel") { client in
        await client.getRefuel().value != nil
    },
    RouteCase(name: "get-next-meal-plan", method: "GET", path: "/v1/meal-plans/next") { client in
        await client.getNextMealPlan().value != nil
    },
    RouteCase(name: "update-meal-plan", method: "PATCH", path: "/v1/meal-plans/:id/meals") { client in
        let body = UpdateMealPlanBody(date: "2026-12-21", slot: .dinner, recipeId: recipeId)
        return await client.updateMealPlan(id: "01936c8e-1c2a-7000-8000-000000000009", body: body).value != nil
    },
    RouteCase(name: "get-recipe", method: "GET", path: "/v1/recipes/:id") { client in
        await client.getRecipe(id: recipeId).value != nil
    },
    RouteCase(name: "list-recipes", method: "GET", path: "/v1/recipes") { client in
        await client.listRecipes(query: RecipeListQuery(limit: 20)).value != nil
    },
    RouteCase(name: "list-grocery-lists", method: "GET", path: "/v1/grocery-lists") { client in
        await client.listGroceryLists().value != nil
    },
    RouteCase(name: "create-grocery-list", method: "POST", path: "/v1/grocery-lists") { client in
        await client.createGroceryList(GroceryListCreateBody(title: "Week", retailer: .paknsave)).value != nil
    },
    RouteCase(name: "get-grocery-list", method: "GET", path: "/v1/grocery-lists/:id") { client in
        await client.getGroceryList(id: listId).value != nil
    },
    RouteCase(name: "update-grocery-list", method: "PATCH", path: "/v1/grocery-lists/:id") { client in
        await client.updateGroceryList(id: listId, body: GroceryListUpdateBody(retailer: .newWorld)).value != nil
    },
    RouteCase(name: "update-grocery-item", method: "PATCH", path: "/v1/grocery-lists/:id/items/:itemId") { client in
        await client.updateGroceryItem(
            listId: listId,
            itemId: itemId,
            body: GroceryItemUpdateBody(version: 1, checked: true)
        ).value != nil
    },
    RouteCase(name: "get-grocery-estimate", method: "GET", path: "/v1/grocery-lists/:id/estimate") { client in
        await client.getGroceryEstimate(listId: listId).value != nil
    },
    RouteCase(name: "list-pantry", method: "GET", path: "/v1/pantry") { client in
        await client.listPantry().value != nil
    },
    RouteCase(name: "create-pantry-item", method: "POST", path: "/v1/pantry") { client in
        await client.createPantryItem(
            PantryItemCreateBody(name: "Rolled oats", quantity: 750, unit: .gram)
        ).value != nil
    },
    RouteCase(name: "update-pantry-item", method: "PATCH", path: "/v1/pantry/:id") { client in
        await client.updatePantryItem(id: pantryId, body: PantryItemUpdateBody(quantity: 500)).value != nil
    },
    RouteCase(name: "delete-pantry-item", method: "DELETE", path: "/v1/pantry/:id") { client in
        await client.deletePantryItem(id: pantryId).value != nil
    },
    RouteCase(name: "create-price", method: "POST", path: "/v1/prices") { client in
        let body = PriceObservationCreateBody(
            name: "Rolled oats",
            retailer: .newWorld,
            packSize: 1000,
            packUnit: "g",
            priceCents: 549,
            unitPriceCents: 549,
            unitPriceBasis: .kg,
            isSpecial: false
        )
        return await client.createPrice(body).value != nil
    },
    RouteCase(name: "scan-receipt", method: "POST", path: "/v1/receipts") { client in
        await client.scanReceipt(ReceiptScanBody(imageBase64: "iVBORw0KGgo=", mediaType: .png)).value != nil
    },
    RouteCase(name: "list-retailers", method: "GET", path: "/v1/retailers") { client in
        await client.listRetailers().value != nil
    },
    RouteCase(name: "list-coach-threads", method: "GET", path: "/v1/coach/threads") { client in
        await client.listCoachThreads().value != nil
    },
    RouteCase(name: "create-coach-thread", method: "POST", path: "/v1/coach/threads") { client in
        await client.createCoachThread(CoachThreadCreateBody(title: "Half marathon block")).value != nil
    },
    RouteCase(name: "get-coach-thread", method: "GET", path: "/v1/coach/threads/:id") { client in
        await client.getCoachThread(id: threadId).value != nil
    },
    RouteCase(name: "send-coach-message", method: "POST", path: "/v1/coach/threads/:id/messages") { client in
        var sawDone = false
        for try await event in client.streamCoachMessage(threadId: threadId, content: "Hi") {
            if case .done = event { sawDone = true }
        }
        return sawDone
    },
    RouteCase(name: "list-proposals", method: "GET", path: "/v1/proposals") { client in
        await client.listProposals().value != nil
    },
    RouteCase(name: "accept-proposal", method: "POST", path: "/v1/proposals/:id/accept") { client in
        await client.acceptProposal(id: proposalId).value != nil
    },
    RouteCase(name: "reject-proposal", method: "POST", path: "/v1/proposals/:id/reject") { client in
        await client.rejectProposal(id: proposalId, body: RejectProposalBody(reason: "Too much")).value != nil
    },
    RouteCase(name: "list-access-tokens", method: "GET", path: "/v1/access-tokens") { client in
        await client.listAccessTokens().value != nil
    },
    RouteCase(name: "create-access-token", method: "POST", path: "/v1/access-tokens") { client in
        await client.createAccessToken(
            AccessTokenCreateBody(name: "Training agent", scopes: [.readTraining])
        ).value != nil
    },
    RouteCase(name: "delete-access-token", method: "DELETE", path: "/v1/access-tokens/:id") { client in
        await client.deleteAccessToken(id: tokenId).value != nil
    },
    RouteCase(name: "mcp", method: "POST", path: "/mcp") { client in
        await client.mcp(
            McpRequestBody(id: .number(1), method: "tools/call"),
            accessToken: "fsk_example"
        ).value != nil
    },
    RouteCase(name: "healthz", method: "GET", path: "/healthz") { client in
        await client.healthz().value != nil
    },
    RouteCase(name: "readyz", method: "GET", path: "/readyz") { client in
        await client.readyz().value != nil
    },
    RouteCase(name: "openapi", method: "GET", path: "/v1/openapi.json") { client in
        await client.openapi().value != nil
    },
    RouteCase(name: "get-job", method: "GET", path: "/v1/jobs/:id") { client in
        await client.getJob(id: jobId).value != nil
    }
]

@Suite struct RouteCoverageTests {
    @Test func everyContractRouteHasAWorkingClientMethod() async throws {
        let index = try FixtureLoader.index()
        let responseFixtures = index.fixtures.filter { $0.kind == "response" }
        let tokens = AuthTokens(accessToken: "access-1", refreshToken: "refresh-1")
        for routeCase in routeCases {
            let transport = StubTransport(
                unary: { request in
                    let url = try requireURL(request)
                    if request.httpMethod == "DELETE" {
                        return (Data(), try makeHTTPResponse(url: url, status: 204))
                    }
                    guard let entry = Self.matchFixture(responseFixtures, request: request) else {
                        throw URLError(.badURL)
                    }
                    let data = try FixtureLoader.data(named: entry.file)
                    return (data, try makeHTTPResponse(url: url, status: 200))
                },
                stream: { request in
                    let url = try requireURL(request)
                    let lines = [
                        #"data: {"type":"done","messageId":"01936c8e-1c2a-7000-8000-000000000023"}"#,
                        ""
                    ]
                    let stream = AsyncThrowingStream<String, Error> { continuation in
                        for line in lines {
                            continuation.yield(line)
                        }
                        continuation.finish()
                    }
                    return (stream, try makeHTTPResponse(url: url, status: 200))
                }
            )
            let client = APIClient(
                baseURL: testBaseURL(),
                transport: transport,
                tokenStore: InMemoryTokenStore(tokens: tokens)
            )
            let succeeded = try await routeCase.call(client)
            #expect(succeeded, "Route \(routeCase.name) did not succeed")
            let request = try #require(transport.requests.last, "Route \(routeCase.name) made no request")
            #expect(request.httpMethod == routeCase.method, "Route \(routeCase.name) method")
            let actualPath = try requireURL(request).path
            #expect(
                Self.pathMatches(template: routeCase.path, actual: actualPath),
                "Route \(routeCase.name): \(actualPath) does not match \(routeCase.path)"
            )
        }
        #expect(routeCases.count == 77)
    }

    private static func matchFixture(
        _ entries: [FixtureIndex.Entry],
        request: URLRequest
    ) -> FixtureIndex.Entry? {
        guard let url = request.url else { return nil }
        let method = request.httpMethod ?? "GET"
        return entries.first { entry in
            entry.method == method && pathMatches(template: entry.path, actual: url.path)
        }
    }

    private static func pathMatches(template: String, actual: String) -> Bool {
        let expected = template.split(separator: "/").map(String.init)
        let received = actual.split(separator: "/").map(String.init)
        guard expected.count == received.count else { return false }
        return zip(expected, received).allSatisfy { part, value in
            part.hasPrefix(":") || part == value
        }
    }
}
