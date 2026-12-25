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
import nz.fuelstride.core.model.RefuelGuidance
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

    /** What to eat and drink after the workout just finished; [Loadable.Empty] when nothing is due. */
    public fun refuel(): Flow<Loadable<RefuelGuidance>> = CachedRead(
        cache = cache,
        cacheKey = REFUEL_KEY,
        area = AREA,
        serializer = RefuelGuidance.serializer(),
        clock = clock,
        fetch = { api.getRefuel() }
    ).observe()

    /** The accepted plan for the week after the current one; [Loadable.Empty] when there is none. */
    public fun nextMealPlan(): Flow<Loadable<MealPlan>> = CachedRead(
        cache = cache,
        cacheKey = NEXT_MEAL_PLAN_KEY,
        area = AREA,
        serializer = MealPlan.serializer(),
        clock = clock,
        fetch = { api.getNextMealPlan() }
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
                cacheKeyFor(result.data.id),
                AREA,
                result.data,
                MealPlan.serializer(),
                clock()
            )

            is ApiResult.Offline -> {
                patchCachedMealPlan(request.params.id, request.body)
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

    /** Which saved week a plan is: a change to next week's must not replace this week's. */
    private suspend fun cacheKeyFor(planId: String): String =
        if (cache.get(NEXT_MEAL_PLAN_KEY, MealPlan.serializer())?.data?.id == planId) {
            NEXT_MEAL_PLAN_KEY
        } else {
            CURRENT_MEAL_PLAN_KEY
        }

    private suspend fun patchCachedMealPlan(planId: String, body: UpdateMealPlanBody) {
        val key = cacheKeyFor(planId)
        val plan = cache.get(key, MealPlan.serializer())?.data?.takeIf { it.id == planId } ?: return
        val updated = plan.copy(days = applyMealUpdate(plan.days, body))
        cache.put(key, AREA, updated, MealPlan.serializer(), clock())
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
        private const val REFUEL_KEY = "nutrition:refuel"
        private const val NEXT_MEAL_PLAN_KEY = "nutrition:next-meal-plan"
    }
}
