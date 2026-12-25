import Foundation

/// Cached-first, then fresh access to nutrition targets, meal plans and recipes.
public struct NutritionRepository: Sendable {
    let api: APIClient
    let cache: any CacheStore
    let loader: RepositoryLoader

    public init(
        api: APIClient,
        cache: any CacheStore,
        now: @escaping @Sendable () -> Date = { Date() }
    ) {
        self.api = api
        self.cache = cache
        self.loader = RepositoryLoader(cache: cache, now: now, hasConnection: api.hasConnection)
    }

    public func targets(from: String, to: String) -> AsyncStream<Loadable<NutritionTargetsResponse>> {
        let query = NutritionTargetsQuery(from: from, to: to)
        return loader.stream(
            key: cacheKey("nutrition.targets", query: query),
            isEmpty: { $0.targets.isEmpty },
            fetch: { [api] in
                await api.getNutritionTargets(from: from, to: to)
            }
        )
    }

    public func currentMealPlan() -> AsyncStream<Loadable<MealPlan>> {
        loader.stream(key: "nutrition.mealPlan.current") { [api] in
            await api.getCurrentMealPlan()
        }
    }

    /// What to eat and drink after the workout just finished; `not_found` when nothing is due.
    public func refuel() -> AsyncStream<Loadable<RefuelGuidance>> {
        loader.stream(key: "nutrition.refuel") { [api] in
            await api.getRefuel()
        }
    }

    /// The accepted plan for the week after the current one; `not_found` when there is none.
    public func nextMealPlan() -> AsyncStream<Loadable<MealPlan>> {
        loader.stream(key: "nutrition.mealPlan.next") { [api] in
            await api.getNextMealPlan()
        }
    }

    public func recipe(id: String) -> AsyncStream<Loadable<Recipe>> {
        loader.stream(key: "nutrition.recipe.\(id)") { [api] in
            await api.getRecipe(id: id)
        }
    }

    public func recipes(
        query: RecipeListQuery = RecipeListQuery()
    ) -> AsyncStream<Loadable<RecipeListResponse>> {
        loader.stream(
            key: cacheKey("nutrition.recipes", query: query),
            isEmpty: { $0.items.isEmpty },
            fetch: { [api] in
                await api.listRecipes(query: query)
            }
        )
    }

    public func generateMealPlan(weekStart: String) async -> APIResult<JobAcceptedResponse> {
        await api.generateMealPlan(weekStart: weekStart)
    }

    public func updateMealPlan(id: String, body: UpdateMealPlanBody) async -> APIResult<MealPlan> {
        await api.updateMealPlan(id: id, body: body)
    }
}
