import Foundation
import Testing
@testable import Fuelstride
@testable import FuelstrideKit

@MainActor
@Suite struct FuelSwapMealViewModelTests {
    private func makeModel(
        harness: FuelTestHarness,
        onChanged: FuelChangeHandler? = nil
    ) -> FuelSwapMealViewModel {
        FuelSwapMealViewModel(
            services: harness.services,
            mealPlanId: FuelTestData.planId,
            date: "2026-12-21",
            slot: .lunch,
            currentRecipeId: FuelTestData.secondRecipeId,
            servings: 1,
            energyUnit: .kJ,
            onChanged: onChanged
        )
    }

    @Test func startsLoading() {
        let model = makeModel(harness: FuelTestHarness())
        #expect(model.state == .loading)
        #expect(model.selectedRecipeId == nil)
    }

    @Test func loadShowsRecipesWithCurrentMarked() async {
        let harness = FuelTestHarness()
        let model = makeModel(harness: harness)
        await model.load()

        guard case .content(let content, let isStale) = model.state else {
            Issue.record("Expected content state")
            return
        }
        #expect(!isStale)
        #expect(content.dateText == "21/12/2026")
        #expect(content.slot == .lunch)
        #expect(content.energyUnit == .kJ)
        #expect(content.recipes.count == 2)
        #expect(content.recipes.first?.isCurrent == false)
        #expect(content.recipes.last?.isCurrent == true)
        #expect(harness.nutrition.recipeListQueries.first?.search == nil)
        #expect(harness.nutrition.recipeListQueries.first?.limit == 30)
    }

    @Test func staleContentIsMarked() async {
        let harness = FuelTestHarness()
        harness.nutrition.recipeListResult = .content(
            RecipeListResponse(items: [FuelTestData.oats], nextCursor: nil),
            isStale: true
        )
        let model = makeModel(harness: harness)
        await model.load()
        guard case .content(_, let isStale) = model.state else {
            Issue.record("Expected content state")
            return
        }
        #expect(isStale)
    }

    @Test func searchSendsTrimmedQuery() async {
        let harness = FuelTestHarness()
        let model = makeModel(harness: harness)
        await model.load()
        model.searchText = "  beans  "
        await model.search()
        #expect(harness.nutrition.recipeListQueries.last?.search == "beans")

        model.searchText = "   "
        await model.search()
        #expect(harness.nutrition.recipeListQueries.last?.search == nil)
    }

    @Test func emptyResultsAreEmpty() async {
        let harness = FuelTestHarness()
        harness.nutrition.recipeListResult = .empty
        let model = makeModel(harness: harness)
        await model.load()
        #expect(model.state == .empty)

        harness.nutrition.recipeListResult = .content(
            RecipeListResponse(items: [], nextCursor: nil),
            isStale: false
        )
        await model.load()
        #expect(model.state == .empty)

        harness.nutrition.recipeListResult = .error(
            .api(APIError(code: .notFound, message: "No recipes"))
        )
        await model.load()
        #expect(model.state == .empty)
    }

    @Test func loadErrorsAreShown() async {
        let harness = FuelTestHarness()
        let model = makeModel(harness: harness)
        harness.nutrition.recipeListResult = .error(.offline)
        await model.load()
        #expect(model.state == .error(.offline))

        harness.nutrition.recipeListResult = .error(.api(apiFailure(.internalError, "Recipes down")))
        await model.load()
        #expect(model.state == .error(.api("Recipes down")))
    }

    @Test func selectRecipeOnlyAcceptsListedRecipes() async {
        let harness = FuelTestHarness()
        let model = makeModel(harness: harness)
        await model.load()
        model.selectRecipe(FuelTestData.recipeId)
        #expect(model.selectedRecipeId == FuelTestData.recipeId)
        model.selectRecipe("not-in-list")
        #expect(model.selectedRecipeId == FuelTestData.recipeId)
    }

    @Test func searchingDropsSelectionNoLongerListed() async {
        let harness = FuelTestHarness()
        let model = makeModel(harness: harness)
        await model.load()
        model.selectRecipe(FuelTestData.recipeId)
        harness.nutrition.recipeListResult = .content(
            RecipeListResponse(items: [FuelTestData.beans], nextCursor: nil),
            isStale: false
        )
        await model.search()
        #expect(model.selectedRecipeId == nil)
    }

    @Test func servingsAreClamped() {
        let model = makeModel(harness: FuelTestHarness())
        model.setServings(4)
        #expect(model.servings == 4)
        model.setServings(40)
        #expect(model.servings == 12)
        model.setServings(-1)
        #expect(model.servings == 1)
    }

    @Test func confirmWithoutSelectionDoesNothing() async {
        let harness = FuelTestHarness()
        let model = makeModel(harness: harness)
        await model.load()
        await model.confirmSwap()
        #expect(harness.nutrition.updateCalls.isEmpty)
        if case .content = model.state {} else {
            Issue.record("Expected content state to remain")
        }
    }

    @Test func confirmSwapSavesAndNotifies() async {
        let harness = FuelTestHarness()
        var changes = 0
        let model = makeModel(harness: harness) { changes += 1 }
        await model.load()
        model.selectRecipe(FuelTestData.recipeId)
        model.setServings(3)
        await model.confirmSwap()

        let call = harness.nutrition.updateCalls.first
        #expect(call?.id == FuelTestData.planId)
        #expect(call?.body.date == "2026-12-21")
        #expect(call?.body.slot == .lunch)
        #expect(call?.body.recipeId == FuelTestData.recipeId)
        #expect(call?.body.servings == 3)
        #expect(changes == 1)
        #expect(model.state == .saved(FuelTestData.mealPlan))
    }

    @Test func savingStateIsVisibleWhileRequestRuns() async {
        let harness = FuelTestHarness()
        let gate = FuelGate()
        harness.nutrition.updateGate = gate
        let model = makeModel(harness: harness)
        await model.load()
        model.selectRecipe(FuelTestData.recipeId)
        let task = Task { await model.confirmSwap() }
        await gate.waitUntilEntered()
        if case .saving = model.state {} else {
            Issue.record("Expected saving state while the update is in flight")
        }
        await gate.open()
        await task.value
        #expect(model.state == .saved(FuelTestData.mealPlan))
    }

    @Test func confirmSwapOfflineIsAnError() async {
        let harness = FuelTestHarness()
        harness.nutrition.updateResult = .offline
        var changes = 0
        let model = makeModel(harness: harness) { changes += 1 }
        await model.load()
        model.selectRecipe(FuelTestData.recipeId)
        await model.confirmSwap()
        #expect(model.state == .error(.offline))
        #expect(changes == 0)
    }

    @Test func confirmSwapApiErrorIsShown() async {
        let harness = FuelTestHarness()
        harness.nutrition.updateResult = .failure(apiFailure(.conflict, "Meal plan changed"))
        let model = makeModel(harness: harness)
        await model.load()
        model.selectRecipe(FuelTestData.recipeId)
        await model.confirmSwap()
        #expect(model.state == .error(.api("Meal plan changed")))
    }

    @Test func loadIfNeededRunsOnce() async {
        let harness = FuelTestHarness()
        let model = makeModel(harness: harness)
        await model.loadIfNeeded()
        await model.loadIfNeeded()
        #expect(harness.nutrition.recipeListQueries.count == 1)
    }
}
