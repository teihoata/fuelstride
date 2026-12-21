package nz.fuelstride.core.repository

import kotlinx.coroutines.flow.Flow
import nz.fuelstride.core.local.Outbox
import nz.fuelstride.core.local.ResponseCache
import nz.fuelstride.core.model.FuelstrideJson
import nz.fuelstride.core.model.GetNutritionTargetsRequest
import nz.fuelstride.core.model.GetRecipeRequest
import nz.fuelstride.core.model.IdParams
import nz.fuelstride.core.model.ListRecipesRequest
import nz.fuelstride.core.model.MealPlan
import nz.fuelstride.core.model.NutritionTargetsQuery
import nz.fuelstride.core.model.NutritionTargetsResponse
import nz.fuelstride.core.model.Recipe
import nz.fuelstride.core.model.RecipeListQuery
import nz.fuelstride.core.model.RecipeListResponse
import nz.fuelstride.core.model.UpdateMealPlanBody
import nz.fuelstride.core.model.UpdateMealPlanRequest
import nz.fuelstride.core.network.ApiClient
import nz.fuelstride.core.network.ApiResult

/** Meal plans, nutrition targets and recipes. */
public class NutritionRepository(
    private val api: ApiClient,
    private val cache: ResponseCache,
    private val outbox: Outbox,
    private val clock: () -> Long = System::currentTimeMillis
) {
    public fun currentMealPlan(): Flow<Loadable<MealPlan>> = CachedRead(
        cache = cache,
        cacheKey = CURRENT_MEAL_PLAN_KEY,
        area = AREA,
        serializer = MealPlan.serializer(),
        clock = clock,
        fetch = { api.getCurrentMealPlan() }
    ).observe()

    public fun targets(from: String, to: String): Flow<Loadable<NutritionTargetsResponse>> = CachedRead(
        cache = cache,
        cacheKey = "nutrition:targets:$from:$to",
        area = AREA,
        serializer = NutritionTargetsResponse.serializer(),
        clock = clock,
        fetch = {
            api.getNutritionTargets(
                GetNutritionTargetsRequest(NutritionTargetsQuery(from = from, to = to))
            )
        }
    ).observe()

    public fun recipes(query: RecipeListQuery = RecipeListQuery()): Flow<Loadable<RecipeListResponse>> {
        val key = "nutrition:recipes:${query.tag ?: ""}:${query.search ?: ""}:" +
            "${query.limit ?: ""}:${query.cursor ?: ""}"
        return CachedRead(
            cache = cache,
            cacheKey = key,
            area = AREA,
            serializer = RecipeListResponse.serializer(),
            clock = clock,
            fetch = { api.listRecipes(ListRecipesRequest(query)) }
        ).observe()
    }

    public fun recipe(id: String): Flow<Loadable<Recipe>> = CachedRead(
        cache = cache,
        cacheKey = "nutrition:recipe:$id",
        area = AREA,
        serializer = Recipe.serializer(),
        clock = clock,
        fetch = { api.getRecipe(GetRecipeRequest(IdParams(id))) }
    ).observe()

    public suspend fun updateMeal(request: UpdateMealPlanRequest): ApiResult<MealPlan> {
        val result = api.updateMealPlan(request)
        when (result) {
            is ApiResult.Success -> cache.put(
                CURRENT_MEAL_PLAN_KEY,
                AREA,
                result.data,
                MealPlan.serializer(),
                clock()
            )

            is ApiResult.Offline -> outbox.enqueue(
                area = AREA,
                operation = "update-meal-plan",
                method = "PATCH",
                path = "/v1/meal-plans/${request.params.id}/meals",
                body = FuelstrideJson.encodeToString(UpdateMealPlanBody.serializer(), request.body)
            )

            is ApiResult.Error -> Unit
        }
        return result
    }

    private companion object {
        private const val AREA = "nutrition"
        private const val CURRENT_MEAL_PLAN_KEY = "nutrition:current-meal-plan"
    }
}
