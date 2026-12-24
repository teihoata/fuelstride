import Foundation
import FuelstrideKit
import Observation

/// Loads one recipe and scales its ingredients by the chosen serving count.
@MainActor
@Observable
final class FuelRecipeDetailViewModel {
    static let servingRange = 1...12

    let services: FuelServices
    let recipeId: String
    private let energyUnit: EnergyUnit

    private(set) var state: FuelScreenState<FuelRecipeDetailModel>
    private(set) var servings: Int
    private(set) var hasLoaded = false
    /// Why what is on screen is saved data that could not be refreshed.
    private(set) var refreshFailure: LoadError?

    init(
        services: FuelServices,
        recipeId: String,
        servings: Double = 1,
        energyUnit: EnergyUnit = .kJ,
        initialState: FuelScreenState<FuelRecipeDetailModel>? = nil
    ) {
        self.services = services
        self.recipeId = recipeId
        self.energyUnit = energyUnit
        self.servings = Self.clampServings(Int(servings.rounded()))
        self.state = initialState ?? .loading
        if initialState != nil {
            hasLoaded = true
            if case .content(_, true)? = initialState {
                refreshFailure = .offline
            }
        }
    }

    func loadIfNeeded() async {
        guard !hasLoaded else { return }
        await load()
    }

    func load() async {
        hasLoaded = true
        state = .loading
        let (loaded, failure) = await settledState(services.nutrition.recipe(id: recipeId))
        refreshFailure = failure
        switch screenState(from: loaded) {
        case .loading:
            state = .loading
        case .empty:
            state = .empty
        case .error(let error):
            state = .error(error)
        case .content(let recipe, let isStale):
            guard !recipe.ingredients.isEmpty else {
                state = .empty
                return
            }
            let model = FuelRecipeDetailModel(recipe: recipe, energyUnit: energyUnit)
            state = .content(model, isStale: isStale)
        }
    }

    func setServings(_ value: Int) {
        servings = Self.clampServings(value)
    }

    private static func clampServings(_ value: Int) -> Int {
        min(max(value, servingRange.lowerBound), servingRange.upperBound)
    }
}
