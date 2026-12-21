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
import nz.fuelstride.core.model.MealPlanDay
import nz.fuelstride.core.model.MealPlanMeal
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

            is ApiResult.Offline -> {
                patchCachedMealPlan(request.body)
                outbox.enqueue(
                    area = AREA,
                    operation = "update-meal-plan",
                    method = "PATCH",
                    path = "/v1/meal-plans/${request.params.id}/meals",
                    body = FuelstrideJson.encodeToString(UpdateMealPlanBody.serializer(), request.body)
                )
            }

            is ApiResult.Error -> Unit
        }
        return result
    }

    private suspend fun patchCachedMealPlan(body: UpdateMealPlanBody) {
        val cached = cache.get(CURRENT_MEAL_PLAN_KEY, MealPlan.serializer()) ?: return
        val plan = cached.data
        val updated = plan.copy(days = applyMealUpdate(plan.days, body))
        cache.put(CURRENT_MEAL_PLAN_KEY, AREA, updated, MealPlan.serializer(), clock())
    }

    private fun applyMealUpdate(days: List<MealPlanDay>, body: UpdateMealPlanBody): List<MealPlanDay> {
        val dayExists = days.any { it.date == body.date }
        if (!dayExists) {
            return if (body.recipeId == null) {
                days
            } else {
                days + MealPlanDay(
                    date = body.date,
                    meals = listOf(MealPlanMeal(body.slot, body.recipeId, body.servings ?: 1.0))
                )
            }
        }
        return days.map { day ->
            if (day.date != body.date) {
                day
            } else {
                val existing = day.meals.firstOrNull { it.slot == body.slot }
                val updatedMeal = when {
                    existing != null -> existing.copy(
                        recipeId = body.recipeId ?: existing.recipeId,
                        servings = body.servings ?: existing.servings
                    )

                    body.recipeId != null -> MealPlanMeal(body.slot, body.recipeId, body.servings ?: 1.0)

                    else -> null
                }
                if (updatedMeal == null) {
                    day
                } else {
                    val meals = if (existing != null) {
                        day.meals.map { if (it.slot == body.slot) updatedMeal else it }
                    } else {
                        day.meals + updatedMeal
                    }
                    day.copy(meals = meals)
                }
            }
        }
    }

    private companion object {
        private const val AREA = "nutrition"
        private const val CURRENT_MEAL_PLAN_KEY = "nutrition:current-meal-plan"
    }
}
