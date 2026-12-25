import Foundation

extension APIClient {
    public func getNutritionTargets(
        from: String,
        to: String
    ) async -> APIResult<NutritionTargetsResponse> {
        await perform(
            .get,
            path: "/v1/nutrition/targets",
            queryItems: queryItems(NutritionTargetsQuery(from: from, to: to))
        )
    }

    public func generateMealPlan(weekStart: String) async -> APIResult<JobAcceptedResponse> {
        await perform(
            .post,
            path: "/v1/meal-plans/generate",
            bodyData: encodeBody(GenerateMealPlanBody(weekStart: weekStart))
        )
    }

    public func getCurrentMealPlan() async -> APIResult<MealPlan> {
        await perform(.get, path: "/v1/meal-plans/current")
    }

    public func getRefuel() async -> APIResult<RefuelGuidance> {
        await perform(.get, path: "/v1/nutrition/refuel")
    }

    public func getNextMealPlan() async -> APIResult<MealPlan> {
        await perform(.get, path: "/v1/meal-plans/next")
    }

    public func updateMealPlan(id: String, body: UpdateMealPlanBody) async -> APIResult<MealPlan> {
        await perform(.patch, path: "/v1/meal-plans/\(id)/meals", bodyData: encodeBody(body))
    }

    public func getRecipe(id: String) async -> APIResult<Recipe> {
        await perform(.get, path: "/v1/recipes/\(id)")
    }

    public func listRecipes(
        query: RecipeListQuery = RecipeListQuery()
    ) async -> APIResult<RecipeListResponse> {
        await perform(.get, path: "/v1/recipes", queryItems: queryItems(query))
    }
}
