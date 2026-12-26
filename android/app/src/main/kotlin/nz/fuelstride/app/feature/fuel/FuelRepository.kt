package nz.fuelstride.app.feature.fuel

import kotlinx.coroutines.flow.Flow
import kotlinx.coroutines.flow.emptyFlow
import nz.fuelstride.core.model.AcceptProposalRequest
import nz.fuelstride.core.model.CreateGroceryListRequest
import nz.fuelstride.core.model.GenerateMealPlanBody
import nz.fuelstride.core.model.GenerateMealPlanRequest
import nz.fuelstride.core.model.GetJobRequest
import nz.fuelstride.core.model.GroceryList
import nz.fuelstride.core.model.GroceryListCreateBody
import nz.fuelstride.core.model.IdParams
import nz.fuelstride.core.model.Job
import nz.fuelstride.core.model.JobAcceptedResponse
import nz.fuelstride.core.model.ListRecipesRequest
import nz.fuelstride.core.model.MeResponse
import nz.fuelstride.core.model.MealPlan
import nz.fuelstride.core.model.MealPlanParams
import nz.fuelstride.core.model.MealSlot
import nz.fuelstride.core.model.NutritionTargetsResponse
import nz.fuelstride.core.model.Proposal
import nz.fuelstride.core.model.ProposalKind
import nz.fuelstride.core.model.ProposalListQuery
import nz.fuelstride.core.model.ProposalListResponse
import nz.fuelstride.core.model.ProposalParams
import nz.fuelstride.core.model.ProposalStatus
import nz.fuelstride.core.model.Recipe
import nz.fuelstride.core.model.RecipeListQuery
import nz.fuelstride.core.model.RecipeListResponse
import nz.fuelstride.core.model.TrainingPlan
import nz.fuelstride.core.model.UpdateMealPlanBody
import nz.fuelstride.core.model.UpdateMealPlanRequest
import nz.fuelstride.core.network.ApiClient
import nz.fuelstride.core.network.ApiResult
import nz.fuelstride.core.repository.AccountRepository
import nz.fuelstride.core.repository.CoachRepository
import nz.fuelstride.core.repository.GroceryRepository
import nz.fuelstride.core.repository.Loadable
import nz.fuelstride.core.repository.NutritionRepository
import nz.fuelstride.core.repository.TrainingRepository

/**
 * The data the Fuel screens need, gathered from the core repositories and the API client.
 *
 * Meal plan generation and its job live on the API client (not the nutrition repository yet), so
 * the Fuel feature wraps them here. Screens depend on this interface, never on the repositories.
 */
@Suppress("TooManyFunctions")
interface FuelRepository {
    fun mealPlan(): Flow<Loadable<MealPlan>>

    fun nextMealPlan(): Flow<Loadable<MealPlan>>

    fun targets(from: String, to: String): Flow<Loadable<NutritionTargetsResponse>>

    fun activePlan(): Flow<Loadable<TrainingPlan>>

    /** Emits after the training plan is stopped. */
    fun planChanges(): Flow<Unit> = emptyFlow()

    fun recipe(id: String): Flow<Loadable<Recipe>>

    fun recipes(): Flow<Loadable<RecipeListResponse>>

    fun profile(): Flow<Loadable<MeResponse>>

    fun pendingMealPlanProposals(): Flow<Loadable<ProposalListResponse>>

    suspend fun updateMeal(
        planId: String,
        date: String,
        slot: MealSlot,
        recipeId: String,
        servings: Double?
    ): ApiResult<MealPlan>

    suspend fun generateMealPlan(weekStart: String): ApiResult<JobAcceptedResponse>

    suspend fun job(id: String): ApiResult<Job>

    suspend fun acceptProposal(id: String): ApiResult<Proposal>

    suspend fun rejectProposal(id: String): ApiResult<Proposal>

    suspend fun createGroceryList(title: String, mealPlanId: String): ApiResult<GroceryList>
}

@Suppress("TooManyFunctions")
internal class CoreFuelRepository(
    private val nutrition: NutritionRepository,
    private val grocery: GroceryRepository,
    private val coach: CoachRepository,
    private val account: AccountRepository,
    private val training: TrainingRepository,
    private val api: ApiClient
) : FuelRepository {
    override fun mealPlan(): Flow<Loadable<MealPlan>> = nutrition.currentMealPlan()

    override fun nextMealPlan(): Flow<Loadable<MealPlan>> = nutrition.nextMealPlan()

    override fun targets(from: String, to: String): Flow<Loadable<NutritionTargetsResponse>> =
        nutrition.targets(from, to)

    override fun activePlan(): Flow<Loadable<TrainingPlan>> = training.activePlan()

    override fun planChanges(): Flow<Unit> = training.planChanges

    override fun recipe(id: String): Flow<Loadable<Recipe>> = nutrition.recipe(id)

    override fun recipes(): Flow<Loadable<RecipeListResponse>> = nutrition.recipes(RecipeListQuery())

    override fun profile(): Flow<Loadable<MeResponse>> = account.me()

    override fun pendingMealPlanProposals(): Flow<Loadable<ProposalListResponse>> = coach.proposals(
        ProposalListQuery(kind = ProposalKind.MEAL_PLAN, status = ProposalStatus.PENDING)
    )

    override suspend fun updateMeal(
        planId: String,
        date: String,
        slot: MealSlot,
        recipeId: String,
        servings: Double?
    ): ApiResult<MealPlan> = nutrition.updateMeal(
        UpdateMealPlanRequest(
            params = MealPlanParams(planId),
            body = UpdateMealPlanBody(
                date = date,
                slot = slot,
                recipeId = recipeId,
                servings = servings
            )
        )
    )

    override suspend fun generateMealPlan(weekStart: String): ApiResult<JobAcceptedResponse> =
        api.generateMealPlan(GenerateMealPlanRequest(GenerateMealPlanBody(weekStart = weekStart)))

    override suspend fun job(id: String): ApiResult<Job> = api.getJob(GetJobRequest(IdParams(id)))

    override suspend fun acceptProposal(id: String): ApiResult<Proposal> =
        coach.acceptProposal(AcceptProposalRequest(ProposalParams(id)))

    override suspend fun rejectProposal(id: String): ApiResult<Proposal> = coach.rejectProposal(id)

    override suspend fun createGroceryList(title: String, mealPlanId: String): ApiResult<GroceryList> =
        grocery.createList(
            CreateGroceryListRequest(
                GroceryListCreateBody(title = title, mealPlanId = mealPlanId)
            )
        )
}
