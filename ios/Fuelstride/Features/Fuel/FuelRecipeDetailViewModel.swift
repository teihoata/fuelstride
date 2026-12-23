import Foundation
import FuelstrideKit
import Observation

/// Loads one recipe and scales its ingredients by the chosen serving count.
@MainActor
@Observable
final class FuelRecipeDetailViewModel {
    static let servingRange = 1...12
    /// Wider when a household's meal opens with more portions than usual.
    let servingRange: ClosedRange<Int>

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
        let asked = Int(servings.rounded())
        let range = Self.servingRange.lowerBound...max(Self.servingRange.upperBound, asked)
        self.servingRange = range
        self.servings = min(max(asked, range.lowerBound), range.upperBound)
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
        servings = min(max(value, servingRange.lowerBound), servingRange.upperBound)
    }
}
