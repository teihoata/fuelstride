import Foundation
import FuelstrideKit

/// Nutrition reads and writes used by the Fuel screens.
protocol FuelNutritionServing: Sendable {
    func targets(from: String, to: String) -> AsyncStream<Loadable<NutritionTargetsResponse>>
    func currentMealPlan() -> AsyncStream<Loadable<MealPlan>>
    func nextMealPlan() -> AsyncStream<Loadable<MealPlan>>
    func recipe(id: String) -> AsyncStream<Loadable<Recipe>>
    func recipes(query: RecipeListQuery) -> AsyncStream<Loadable<RecipeListResponse>>
    func generateMealPlan(weekStart: String) async -> APIResult<JobAcceptedResponse>
    func updateMealPlan(id: String, body: UpdateMealPlanBody) async -> APIResult<MealPlan>
}

/// Whether there is an active training plan.
protocol FuelTrainingPlanServing: Sendable {
    func activePlan() -> AsyncStream<Loadable<TrainingPlan>>
}

/// Says nothing about the plan, for previews.
struct UnknownFuelTrainingPlan: FuelTrainingPlanServing {
    func activePlan() -> AsyncStream<Loadable<TrainingPlan>> {
        AsyncStream { $0.finish() }
    }
}

/// Proposals the Fuel screens review and accept or reject.
protocol FuelProposalServing: Sendable {
    func proposals(query: ProposalListQuery) -> AsyncStream<Loadable<ProposalListResponse>>
    func acceptProposal(id: String) async -> APIResult<Proposal>
    func rejectProposal(id: String, body: RejectProposalBody) async -> APIResult<Proposal>
}

/// Grocery list creation from the week's meal plan.
protocol FuelGroceryServing: Sendable {
    func createList(_ body: GroceryListCreateBody) async -> APIResult<GroceryList>
}

/// The profile's dietary preferences and energy unit.
protocol FuelAccountServing: MealPreferencesServicing {
    func me() -> AsyncStream<Loadable<MeResponse>>
}

/// Job status polling for meal-plan generation.
protocol FuelJobProviding: Sendable {
    func getJob(id: String) async -> APIResult<Job>
}

extension NutritionRepository: FuelNutritionServing {}
extension TrainingRepository: FuelTrainingPlanServing {}
extension CoachRepository: FuelProposalServing {}
extension GroceryRepository: FuelGroceryServing {}
extension AccountRepository: FuelAccountServing {}
extension APIClient: FuelJobProviding {}

/// The services the Fuel screens share. Previews and tests supply fakes.
struct FuelServices: Sendable {
    let nutrition: any FuelNutritionServing
    let proposals: any FuelProposalServing
    let grocery: any FuelGroceryServing
    let account: any FuelAccountServing
    let jobs: any FuelJobProviding
    var confirmations: any MealPreferencesConfirmations = InMemoryMealPreferencesConfirmations()
    var trainingPlan: any FuelTrainingPlanServing = UnknownFuelTrainingPlan()
}

/// Called after a change that the Fuel home screen should reload.
typealias FuelChangeHandler = @MainActor () -> Void
