import Foundation
import FuelstrideKit

/// Services that never load, used by the Fuel previews that start in a fixed state.
enum FuelPreviewServices {
    static let services = FuelServices(
        nutrition: PreviewFuelNutrition(),
        proposals: PreviewFuelProposals(),
        grocery: PreviewFuelGrocery(),
        account: PreviewFuelAccount(),
        jobs: PreviewFuelJobs()
    )
}

private func previewStream<Value: Sendable>() -> AsyncStream<Loadable<Value>> {
    AsyncStream { continuation in
        continuation.finish()
    }
}

private func previewFailure<Value: Sendable>() -> APIResult<Value> {
    .failure(APIError(code: .featureUnavailable, message: "Previews do not load data"))
}

private struct PreviewFuelNutrition: FuelNutritionServing {
    func targets(from: String, to: String) -> AsyncStream<Loadable<NutritionTargetsResponse>> {
        previewStream()
    }

    func currentMealPlan() -> AsyncStream<Loadable<MealPlan>> {
        previewStream()
    }

    func nextMealPlan() -> AsyncStream<Loadable<MealPlan>> {
        previewStream()
    }

    func recipe(id: String) -> AsyncStream<Loadable<Recipe>> {
        previewStream()
    }

    func recipes(query: RecipeListQuery) -> AsyncStream<Loadable<RecipeListResponse>> {
        previewStream()
    }

    func generateMealPlan(weekStart: String) async -> APIResult<JobAcceptedResponse> {
        previewFailure()
    }

    func updateMealPlan(id: String, body: UpdateMealPlanBody) async -> APIResult<MealPlan> {
        previewFailure()
    }
}

private struct PreviewFuelProposals: FuelProposalServing {
    func proposals(query: ProposalListQuery) -> AsyncStream<Loadable<ProposalListResponse>> {
        previewStream()
    }

    func acceptProposal(id: String) async -> APIResult<Proposal> {
        previewFailure()
    }

    func rejectProposal(id: String, body: RejectProposalBody) async -> APIResult<Proposal> {
        previewFailure()
    }
}

private struct PreviewFuelGrocery: FuelGroceryServing {
    func createList(_ body: GroceryListCreateBody) async -> APIResult<GroceryList> {
        previewFailure()
    }
}

private struct PreviewFuelAccount: FuelAccountServing {
    func me() -> AsyncStream<Loadable<MeResponse>> {
        previewStream()
    }

    func freshMe() async -> APIResult<MeResponse> {
        previewFailure()
    }

    func updateMe(_ body: UpdateMeBody) async -> APIResult<MeResponse> {
        previewFailure()
    }
}

private struct PreviewFuelJobs: FuelJobProviding {
    func getJob(id: String) async -> APIResult<Job> {
        previewFailure()
    }
}
