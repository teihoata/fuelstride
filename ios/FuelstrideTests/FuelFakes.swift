import Foundation
@testable import Fuelstride
@testable import FuelstrideKit

final class FakeFuelNutrition: FuelNutritionServing, @unchecked Sendable {
    var targetsResult: Loadable<NutritionTargetsResponse> = .content(
        FuelTestData.targetsResponse,
        isStale: false
    )
    var planResult: Loadable<MealPlan> = .content(FuelTestData.mealPlan, isStale: false)
    var nextPlanResult: Loadable<MealPlan> = .error(.api(APIError(code: .notFound, message: "No next week")))
    var recipeResults: [String: Loadable<Recipe>] = [
        FuelTestData.recipeId: .content(FuelTestData.oats, isStale: false),
        FuelTestData.secondRecipeId: .content(FuelTestData.beans, isStale: false)
    ]
    var recipeListResult: Loadable<RecipeListResponse> = .content(
        RecipeListResponse(items: [FuelTestData.oats, FuelTestData.beans], nextCursor: nil),
        isStale: false
    )
    var generateResult: APIResult<JobAcceptedResponse> = .success(JobAcceptedResponse(jobId: FuelTestData.jobId))
    var updateResult: APIResult<MealPlan> = .success(FuelTestData.mealPlan)
    var generateGate: FuelGate?
    var updateGate: FuelGate?

    private(set) var planCallCount = 0
    private(set) var targetsCallCount = 0
    private(set) var recipeCallIds: [String] = []
    private(set) var recipeListQueries: [RecipeListQuery] = []
    private(set) var generateWeekStarts: [String] = []
    private(set) var updateCalls: [(id: String, body: UpdateMealPlanBody)] = []

    func targets(from: String, to: String) -> AsyncStream<Loadable<NutritionTargetsResponse>> {
        targetsCallCount += 1
        return fuelStream(targetsResult)
    }

    func currentMealPlan() -> AsyncStream<Loadable<MealPlan>> {
        planCallCount += 1
        return fuelStream(planResult)
    }

    func nextMealPlan() -> AsyncStream<Loadable<MealPlan>> {
        fuelStream(nextPlanResult)
    }

    func recipe(id: String) -> AsyncStream<Loadable<Recipe>> {
        recipeCallIds.append(id)
        let result = recipeResults[id]
            ?? .error(.api(APIError(code: .notFound, message: "Recipe not found")))
        return fuelStream(result)
    }

    func recipes(query: RecipeListQuery) -> AsyncStream<Loadable<RecipeListResponse>> {
        recipeListQueries.append(query)
        return fuelStream(recipeListResult)
    }

    func generateMealPlan(weekStart: String) async -> APIResult<JobAcceptedResponse> {
        generateWeekStarts.append(weekStart)
        if let generateGate {
            await generateGate.wait()
        }
        return generateResult
    }

    func updateMealPlan(id: String, body: UpdateMealPlanBody) async -> APIResult<MealPlan> {
        updateCalls.append((id: id, body: body))
        if let updateGate {
            await updateGate.wait()
        }
        return updateResult
    }
}

final class FakeFuelProposals: FuelProposalServing, @unchecked Sendable {
    var proposalsResult: Loadable<ProposalListResponse> = .content(
        ProposalListResponse(items: [FuelTestData.proposal()], nextCursor: nil),
        isStale: false
    )
    var acceptResult: APIResult<Proposal> = .success(FuelTestData.proposal(status: .accepted))
    var rejectResult: APIResult<Proposal> = .success(FuelTestData.proposal(status: .rejected))
    var acceptGate: FuelGate?
    var rejectGate: FuelGate?

    private(set) var proposalQueries: [ProposalListQuery] = []
    private(set) var acceptedIds: [String] = []
    private(set) var rejectedIds: [String] = []
    private(set) var rejectBodies: [RejectProposalBody] = []

    func proposals(query: ProposalListQuery) -> AsyncStream<Loadable<ProposalListResponse>> {
        proposalQueries.append(query)
        return fuelStream(proposalsResult)
    }

    func acceptProposal(id: String) async -> APIResult<Proposal> {
        acceptedIds.append(id)
        if let acceptGate {
            await acceptGate.wait()
        }
        return acceptResult
    }

    func rejectProposal(id: String, body: RejectProposalBody) async -> APIResult<Proposal> {
        rejectedIds.append(id)
        rejectBodies.append(body)
        if let rejectGate {
            await rejectGate.wait()
        }
        return rejectResult
    }
}

final class FakeFuelGrocery: FuelGroceryServing, @unchecked Sendable {
    var createResult: APIResult<GroceryList> = .success(FuelTestData.groceryList)
    var createGate: FuelGate?
    private(set) var createBodies: [GroceryListCreateBody] = []

    func createList(_ body: GroceryListCreateBody) async -> APIResult<GroceryList> {
        createBodies.append(body)
        if let createGate {
            await createGate.wait()
        }
        return createResult
    }
}

final class FakeFuelAccount: FuelAccountServing, @unchecked Sendable {
    var meResult: Loadable<MeResponse> = .content(FuelTestData.meResponse, isStale: false)
    private(set) var meCallCount = 0
    /// Nil answers with whatever `meResult` holds.
    var freshResult: APIResult<MeResponse>?
    var updateResult: APIResult<MeResponse> = .offline
    private(set) var updateBodies: [UpdateMeBody] = []

    func freshMe() async -> APIResult<MeResponse> {
        if let freshResult { return freshResult }
        switch meResult {
        case .content(let response, false): return .success(response)
        case .error(.api(let error)): return .failure(error)
        default: return .offline
        }
    }

    func updateMe(_ body: UpdateMeBody) async -> APIResult<MeResponse> {
        updateBodies.append(body)
        return updateResult
    }

    func me() -> AsyncStream<Loadable<MeResponse>> {
        meCallCount += 1
        return fuelStream(meResult)
    }
}

final class FakeFuelJobs: FuelJobProviding, @unchecked Sendable {
    var results: [APIResult<Job>] = [.success(FuelTestData.job(status: .succeeded))]
    private(set) var polledIds: [String] = []
    private var index = 0

    func getJob(id: String) async -> APIResult<Job> {
        polledIds.append(id)
        guard index < results.count else {
            return results.last ?? .failure(APIError(code: .internalError, message: "No job result"))
        }
        let result = results[index]
        index += 1
        return result
    }
}

final class FakeFuelTrainingPlan: FuelTrainingPlanServing, @unchecked Sendable {
    var result: Loadable<TrainingPlan> = .loading

    func activePlan() -> AsyncStream<Loadable<TrainingPlan>> {
        let result = result
        return AsyncStream { continuation in
            continuation.yield(result)
            continuation.finish()
        }
    }
}

final class FuelTestHarness {
    let trainingPlan = FakeFuelTrainingPlan()
    let nutrition = FakeFuelNutrition()
    let proposals = FakeFuelProposals()
    let grocery = FakeFuelGrocery()
    let account = FakeFuelAccount()
    let jobs = FakeFuelJobs()

    var services: FuelServices {
        FuelServices(
            nutrition: nutrition,
            proposals: proposals,
            grocery: grocery,
            account: account,
            jobs: jobs,
            trainingPlan: trainingPlan
        )
    }
}

func apiFailure(_ code: APIErrorCode = .internalError, _ message: String = "Server error") -> APIError {
    APIError(code: code, message: message)
}
