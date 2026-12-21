import Foundation
import Testing
@testable import Fuelstride
@testable import FuelstrideKit

@MainActor
@Suite struct FuelRecipeDetailViewModelTests {
    @Test func startsLoading() {
        let model = FuelRecipeDetailViewModel(
            services: FuelTestHarness().services,
            recipeId: FuelTestData.recipeId
        )
        #expect(model.state == .loading)
        #expect(model.servings == 1)
    }

    @Test func loadShowsRecipeWithScaledIngredients() async {
        let harness = FuelTestHarness()
        let model = FuelRecipeDetailViewModel(
            services: harness.services,
            recipeId: FuelTestData.recipeId,
            servings: 2
        )
        await model.load()

        guard case .content(let detail, let isStale) = model.state else {
            Issue.record("Expected content state")
            return
        }
        #expect(!isStale)
        #expect(detail.title == "Overnight oats with berries")
        #expect(detail.timeText == "10 min")
        #expect(detail.baseServings == 2)
        let doubled = detail.scaledIngredients(servings: 2)
        #expect(doubled.map(\.amount) == ["80 g", "250 ml", "100 g"])
        #expect(doubled.first?.name == "Rolled oats")

        model.setServings(4)
        #expect(model.servings == 4)
        if case .content(let scaled, _) = model.state {
            #expect(scaled.scaledIngredients(servings: model.servings).map(\.amount) == [
                "160 g", "500 ml", "200 g"
            ])
        }
    }

    @Test func servingsAreClampedToRange() {
        let model = FuelRecipeDetailViewModel(
            services: FuelTestHarness().services,
            recipeId: FuelTestData.recipeId,
            servings: 0
        )
        #expect(model.servings == 1)
        model.setServings(99)
        #expect(model.servings == 12)
        model.setServings(0)
        #expect(model.servings == 1)
        let rounded = FuelRecipeDetailViewModel(
            services: FuelTestHarness().services,
            recipeId: FuelTestData.recipeId,
            servings: 1.6
        )
        #expect(rounded.servings == 2)
    }

    @Test func staleContentIsMarked() async {
        let harness = FuelTestHarness()
        harness.nutrition.recipeResults[FuelTestData.recipeId] = .content(FuelTestData.oats, isStale: true)
        let model = FuelRecipeDetailViewModel(services: harness.services, recipeId: FuelTestData.recipeId)
        await model.load()
        guard case .content(_, let isStale) = model.state else {
            Issue.record("Expected content state")
            return
        }
        #expect(isStale)
    }

    @Test func notFoundIsEmpty() async {
        let harness = FuelTestHarness()
        harness.nutrition.recipeResults[FuelTestData.recipeId] = .error(
            .api(APIError(code: .notFound, message: "Missing recipe"))
        )
        let model = FuelRecipeDetailViewModel(services: harness.services, recipeId: FuelTestData.recipeId)
        await model.load()
        #expect(model.state == .empty)
    }

    @Test func recipeWithoutIngredientsIsEmpty() async {
        let harness = FuelTestHarness()
        let recipe = Recipe(
            id: FuelTestData.recipeId,
            title: "Water",
            servings: 1,
            timeMin: 1,
            ingredients: [],
            steps: ["Pour."],
            perServing: FuelTestData.oats.perServing,
            tags: [],
            origin: .library
        )
        harness.nutrition.recipeResults[FuelTestData.recipeId] = .content(recipe, isStale: false)
        let model = FuelRecipeDetailViewModel(services: harness.services, recipeId: FuelTestData.recipeId)
        await model.load()
        #expect(model.state == .empty)
    }

    @Test func offlineErrorIsShown() async {
        let harness = FuelTestHarness()
        harness.nutrition.recipeResults[FuelTestData.recipeId] = .error(.offline)
        let model = FuelRecipeDetailViewModel(services: harness.services, recipeId: FuelTestData.recipeId)
        await model.load()
        #expect(model.state == .error(.offline))
    }

    @Test func apiErrorIsShown() async {
        let harness = FuelTestHarness()
        harness.nutrition.recipeResults[FuelTestData.recipeId] = .error(
            .api(apiFailure(.internalError, "Recipe service down"))
        )
        let model = FuelRecipeDetailViewModel(services: harness.services, recipeId: FuelTestData.recipeId)
        await model.load()
        #expect(model.state == .error(.api("Recipe service down")))
    }

    @Test func loadIfNeededRunsOnce() async {
        let harness = FuelTestHarness()
        let model = FuelRecipeDetailViewModel(services: harness.services, recipeId: FuelTestData.recipeId)
        await model.loadIfNeeded()
        await model.loadIfNeeded()
        #expect(harness.nutrition.recipeCallIds == [FuelTestData.recipeId])
    }
}
