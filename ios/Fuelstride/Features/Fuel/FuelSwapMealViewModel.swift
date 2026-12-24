import Foundation
import FuelstrideKit
import Observation

/// Searches for a replacement recipe and swaps it into a meal plan slot.
@MainActor
@Observable
final class FuelSwapMealViewModel {
    static let servingRange = 1...12

    let services: FuelServices
    let mealPlanId: String
    let date: String
    let slot: MealSlot
    let currentRecipeId: String
    private let energyUnit: EnergyUnit
    private let onChanged: FuelChangeHandler?

    private(set) var state: FuelSwapState
    private(set) var servings: Int
    private(set) var selectedRecipeId: String?
    private(set) var hasLoaded = false
    /// Why what is on screen is saved data that could not be refreshed.
    private(set) var refreshFailure: LoadError?
    var searchText = ""

    init(
        services: FuelServices,
        mealPlanId: String,
        date: String,
        slot: MealSlot,
        currentRecipeId: String,
        servings: Double = 1,
        energyUnit: EnergyUnit = .kJ,
        onChanged: FuelChangeHandler? = nil,
        initialState: FuelSwapState? = nil,
        initialSearchText: String = "",
        initialSelection: String? = nil
    ) {
        self.services = services
        self.mealPlanId = mealPlanId
        self.date = date
        self.slot = slot
        self.currentRecipeId = currentRecipeId
        self.energyUnit = energyUnit
        self.onChanged = onChanged
        self.servings = Self.clampServings(Int(servings.rounded()))
        self.state = initialState ?? .loading
        self.selectedRecipeId = initialSelection
        self.searchText = initialSearchText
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
        await fetchRecipes()
    }

    func search() async {
        await load()
    }

    func selectRecipe(_ id: String) {
        guard case .content(let content, _) = state,
              content.recipes.contains(where: { $0.id == id })
        else {
            return
        }
        selectedRecipeId = id
    }

    func setServings(_ value: Int) {
        servings = Self.clampServings(value)
    }

    func confirmSwap() async {
        guard case .content(let content, _) = state,
              let recipeId = selectedRecipeId
        else {
            return
        }
        state = .saving(content)
        let body = UpdateMealPlanBody(
            date: date,
            slot: slot,
            recipeId: recipeId,
            servings: Double(servings)
        )
        let result = await services.nutrition.updateMealPlan(id: mealPlanId, body: body)
        switch result {
        case .success(let plan):
            onChanged?()
            state = .saved(plan)
        case .offline:
            state = .error(.offline)
        case .failure(let error):
            state = .error(.api(error.message))
        }
    }

    private func fetchRecipes() async {
        let trimmed = searchText.trimmingCharacters(in: .whitespacesAndNewlines)
        let query = RecipeListQuery(limit: 30, search: trimmed.isEmpty ? nil : trimmed)
        let (loaded, failure) = await settledState(services.nutrition.recipes(query: query))
        refreshFailure = failure
        switch loaded {
        case .loading, .refreshFailed:
            state = .loading
        case .empty:
            state = .empty
        case .error(let error):
            if FuelScreenError.isNotFound(error) {
                state = .empty
            } else {
                state = .error(FuelScreenError(error))
            }
        case .content(let page, let isStale):
            guard !page.items.isEmpty else {
                state = .empty
                return
            }
            let options = page.items.map { recipe in
                FuelRecipeOption(
                    id: recipe.id,
                    title: recipe.title,
                    timeMinutes: recipe.timeMin,
                    energyKJ: recipe.perServing.energyKJ,
                    tags: recipe.tags.map(RecipeTagText.text),
                    isCurrent: recipe.id == currentRecipeId,
                    ingredients: recipe.ingredients
                )
            }
            if let selectedRecipeId, !options.contains(where: { $0.id == selectedRecipeId }) {
                self.selectedRecipeId = nil
            }
            let content = FuelSwapContent(
                date: date,
                slot: slot,
                currentRecipeId: currentRecipeId,
                energyUnit: energyUnit,
                recipes: options
            )
            state = .content(content, isStale: isStale)
        }
    }

    private static func clampServings(_ value: Int) -> Int {
        min(max(value, servingRange.lowerBound), servingRange.upperBound)
    }
}
