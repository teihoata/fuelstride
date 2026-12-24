package nz.fuelstride.app.feature.fuel

import java.time.LocalDate
import kotlinx.coroutines.CompletableDeferred
import kotlinx.coroutines.Dispatchers
import kotlinx.coroutines.ExperimentalCoroutinesApi
import kotlinx.coroutines.flow.Flow
import kotlinx.coroutines.flow.flow
import kotlinx.coroutines.flow.flowOf
import kotlinx.coroutines.test.TestScope
import kotlinx.coroutines.test.UnconfinedTestDispatcher
import kotlinx.coroutines.test.resetMain
import kotlinx.coroutines.test.runTest
import kotlinx.coroutines.test.setMain
import kotlinx.serialization.json.JsonElement
import nz.fuelstride.core.model.Aisle
import nz.fuelstride.core.model.Allergen
import nz.fuelstride.core.model.CookingSkill
import nz.fuelstride.core.model.DayType
import nz.fuelstride.core.model.DietaryPattern
import nz.fuelstride.core.model.DietaryPrefs
import nz.fuelstride.core.model.EnergyUnit
import nz.fuelstride.core.model.FuelstrideJson
import nz.fuelstride.core.model.GroceryList
import nz.fuelstride.core.model.Ingredient
import nz.fuelstride.core.model.Job
import nz.fuelstride.core.model.JobAcceptedResponse
import nz.fuelstride.core.model.JobStatus
import nz.fuelstride.core.model.MeResponse
import nz.fuelstride.core.model.MealPlan
import nz.fuelstride.core.model.MealPlanDay
import nz.fuelstride.core.model.MealPlanMeal
import nz.fuelstride.core.model.MealPlanStatus
import nz.fuelstride.core.model.MealSlot
import nz.fuelstride.core.model.Nutrition
import nz.fuelstride.core.model.NutritionTargets
import nz.fuelstride.core.model.NutritionTargetsResponse
import nz.fuelstride.core.model.Profile
import nz.fuelstride.core.model.Proposal
import nz.fuelstride.core.model.ProposalCreator
import nz.fuelstride.core.model.ProposalKind
import nz.fuelstride.core.model.ProposalListResponse
import nz.fuelstride.core.model.ProposalStatus
import nz.fuelstride.core.model.QuantityUnit
import nz.fuelstride.core.model.Recipe
import nz.fuelstride.core.model.RecipeListResponse
import nz.fuelstride.core.model.RecipeOrigin
import nz.fuelstride.core.model.TrainingPlan
import nz.fuelstride.core.model.User
import nz.fuelstride.core.network.ApiResult
import nz.fuelstride.core.repository.LoadErrorKind
import nz.fuelstride.core.repository.Loadable

internal val testToday: LocalDate = LocalDate.parse("2026-12-21")

internal val sampleUser = User(
    id = "user-1",
    email = "test@example.test",
    createdAt = "2026-12-01T00:00:00Z"
)

internal fun sampleProfile(energyUnit: EnergyUnit = EnergyUnit.KJ): Profile = Profile(
    userId = "user-1",
    displayName = "Sam",
    timeZone = "Pacific/Auckland",
    locale = "en-NZ",
    energyUnit = energyUnit,
    dietary = DietaryPrefs(
        pattern = DietaryPattern.VEGETARIAN,
        allergens = listOf(Allergen.PEANUTS, Allergen.SESAME),
        dislikes = listOf("mushrooms"),
        cookingSkill = CookingSkill.CONFIDENT,
        maxWeeknightMinutes = 30
    ),
    householdSize = 2
)

internal val sampleMe: MeResponse = MeResponse(user = sampleUser, profile = sampleProfile())

internal val oatsRecipe = Recipe(
    id = "recipe-oats",
    title = "Overnight oats with berries",
    servings = 2,
    timeMin = 10.0,
    ingredients = listOf(
        Ingredient(
            name = "Rolled oats",
            quantity = 80.0,
            unit = QuantityUnit.G,
            grams = 80.0,
            category = Aisle.PANTRY,
            foodId = "FOOD-0012"
        ),
        Ingredient(
            name = "Milk",
            quantity = 250.0,
            unit = QuantityUnit.ML,
            grams = 258.0,
            category = Aisle.DAIRY_EGGS
        ),
        Ingredient(
            name = "Bananas",
            quantity = 1.0,
            unit = QuantityUnit.EACH,
            grams = 120.0,
            category = Aisle.PRODUCE
        )
    ),
    steps = listOf("Combine oats and milk in a jar.", "Chill overnight and top with berries."),
    perServing = Nutrition(energyKJ = 1850.0, proteinG = 24.0, carbsG = 68.0, fatG = 18.0, fibreG = 9.0),
    tags = listOf("breakfast", "high-carb"),
    origin = RecipeOrigin.LIBRARY
)

internal val toastRecipe = Recipe(
    id = "recipe-toast",
    title = "Avocado toast",
    servings = 1,
    timeMin = 5.0,
    ingredients = listOf(
        Ingredient(
            name = "Sourdough bread",
            quantity = 2.0,
            unit = QuantityUnit.EACH,
            grams = 90.0,
            category = Aisle.BAKERY
        )
    ),
    steps = listOf("Toast the bread.", "Mash the avocado on top."),
    perServing = Nutrition(energyKJ = 1400.0, proteinG = 12.0, carbsG = 42.0, fatG = 20.0, fibreG = 8.0),
    tags = listOf("lunch"),
    origin = RecipeOrigin.AI
)

internal val snackRecipe = Recipe(
    id = "recipe-apple",
    title = "Apple with almond butter",
    servings = 1,
    timeMin = 5.0,
    ingredients = listOf(
        Ingredient(
            name = "Apple",
            quantity = 1.0,
            unit = QuantityUnit.EACH,
            grams = 180.0,
            category = Aisle.PRODUCE
        ),
        Ingredient(
            name = "Almond butter",
            quantity = 15.0,
            unit = QuantityUnit.G,
            grams = 15.0,
            category = Aisle.PANTRY
        )
    ),
    steps = listOf("Core and slice the apple.", "Serve with almond butter."),
    perServing = Nutrition(energyKJ = 780.0, proteinG = 5.0, carbsG = 22.0, fatG = 12.0, fibreG = 5.0),
    tags = listOf("snack"),
    origin = RecipeOrigin.LIBRARY
)

internal val dinnerRecipe = Recipe(
    id = "recipe-traybake",
    title = "Kūmara and chickpea traybake",
    servings = 2,
    timeMin = 35.0,
    ingredients = listOf(
        Ingredient(
            name = "Kūmara",
            quantity = 400.0,
            unit = QuantityUnit.G,
            grams = 400.0,
            category = Aisle.PRODUCE
        ),
        Ingredient(
            name = "Chickpeas",
            quantity = 400.0,
            unit = QuantityUnit.G,
            grams = 400.0,
            category = Aisle.PANTRY
        )
    ),
    steps = listOf("Roast the kūmara and chickpeas.", "Serve with yoghurt dressing."),
    perServing = Nutrition(energyKJ = 2400.0, proteinG = 22.0, carbsG = 78.0, fatG = 16.0, fibreG = 15.0),
    tags = listOf("dinner", "vegetarian"),
    origin = RecipeOrigin.LIBRARY
)

internal val sampleRecipes: List<Recipe> = listOf(oatsRecipe, toastRecipe, snackRecipe, dinnerRecipe)

internal val sampleMealPlan = MealPlan(
    id = "plan-1",
    userId = "user-1",
    weekStart = "2026-12-21",
    status = MealPlanStatus.ACTIVE,
    days = listOf(
        MealPlanDay(
            date = "2026-12-21",
            meals = listOf(
                MealPlanMeal(slot = MealSlot.BREAKFAST, recipeId = "recipe-oats", servings = 1.0),
                MealPlanMeal(slot = MealSlot.LUNCH, recipeId = "recipe-toast", servings = 1.0),
                MealPlanMeal(slot = MealSlot.DINNER, recipeId = "recipe-traybake", servings = 1.0),
                MealPlanMeal(slot = MealSlot.SNACK, recipeId = "recipe-apple", servings = 1.0)
            )
        ),
        MealPlanDay(
            date = "2026-12-22",
            meals = listOf(
                MealPlanMeal(slot = MealSlot.LUNCH, recipeId = "recipe-toast", servings = 2.0)
            )
        )
    )
)

internal val sampleNextMealPlan = sampleMealPlan.copy(
    id = "plan-2",
    weekStart = "2026-12-28",
    days = listOf(
        MealPlanDay(
            date = "2026-12-29",
            meals = listOf(MealPlanMeal(slot = MealSlot.DINNER, recipeId = "recipe-traybake", servings = 1.0))
        )
    )
)

internal val sampleTargetsResponse = NutritionTargetsResponse(
    from = "2026-12-21",
    to = "2026-12-27",
    targets = listOf(
        NutritionTargets(
            date = "2026-12-21",
            dayType = DayType.HARD,
            energyKJ = 11_500.0,
            proteinG = 135.0,
            carbsG = 420.0,
            fatG = 95.0,
            fibreG = 35.0,
            fluidMl = 3_000.0
        ),
        NutritionTargets(
            date = "2026-12-22",
            dayType = DayType.REST,
            energyKJ = 9_000.0,
            proteinG = 110.0,
            carbsG = 250.0,
            fatG = 80.0,
            fibreG = 30.0,
            fluidMl = 2_500.0
        )
    )
)

internal fun encodePlanPayload(plan: MealPlan): JsonElement =
    FuelstrideJson.encodeToJsonElement(MealPlan.serializer(), plan)

internal fun sampleProposal(
    id: String = "proposal-1",
    kind: ProposalKind = ProposalKind.MEAL_PLAN,
    status: ProposalStatus = ProposalStatus.PENDING,
    payload: JsonElement = encodePlanPayload(sampleMealPlan),
    summary: String = "A balanced week with quick breakfasts."
): Proposal = Proposal(
    id = id,
    userId = "user-1",
    kind = kind,
    payload = payload,
    summary = summary,
    status = status,
    createdBy = ProposalCreator.GENERATOR
)

internal fun sampleJob(id: String = "job-1", status: JobStatus = JobStatus.QUEUED, error: String? = null): Job = Job(
    id = id,
    kind = "meal_plan_generation",
    status = status,
    createdAt = "2026-12-21T00:00:00Z",
    startedAt = if (status == JobStatus.QUEUED) null else "2026-12-21T00:00:01Z",
    finishedAt = if (status == JobStatus.SUCCEEDED || status == JobStatus.FAILED) {
        "2026-12-21T00:00:10Z"
    } else {
        null
    },
    error = error?.let { message ->
        nz.fuelstride.core.model.ApiError(code = nz.fuelstride.core.model.ErrorCode.UPSTREAM_ERROR, message = message)
    }
)

internal val sampleGroceryList = GroceryList(
    id = "list-1",
    userId = "user-1",
    mealPlanId = "plan-1",
    title = "Meal plan week of 21/12/2026",
    retailer = null,
    items = emptyList()
)

internal data class UpdateMealCall(
    val planId: String,
    val date: String,
    val slot: MealSlot,
    val recipeId: String,
    val servings: Double?
)

@Suppress("TooManyFunctions")
internal class FakeFuelRepository : FuelRepository {
    var mealPlanValue: Loadable<MealPlan> = Loadable.Content(sampleMealPlan, isStale = false)
    var nextMealPlanValue: Loadable<MealPlan> = Loadable.Empty
    var targetsValue: Loadable<NutritionTargetsResponse> = Loadable.Content(sampleTargetsResponse, isStale = false)
    var recipesValue: Loadable<RecipeListResponse> = Loadable.Content(
        RecipeListResponse(items = sampleRecipes, nextCursor = null),
        isStale = false
    )
    var profileValue: Loadable<MeResponse> = Loadable.Content(sampleMe, isStale = false)
    var proposalsValue: Loadable<ProposalListResponse> = Loadable.Content(
        ProposalListResponse(items = listOf(sampleProposal()), nextCursor = null),
        isStale = false
    )
    var activePlanValue: Loadable<TrainingPlan> = Loadable.Error(LoadErrorKind.OFFLINE)
    var recipeValues: MutableMap<String, Loadable<Recipe>> = mutableMapOf(
        "recipe-oats" to Loadable.Content(oatsRecipe, isStale = false),
        "recipe-toast" to Loadable.Content(toastRecipe, isStale = false),
        "recipe-apple" to Loadable.Content(snackRecipe, isStale = false),
        "recipe-traybake" to Loadable.Content(dinnerRecipe, isStale = false)
    )

    var updateMealResult: ApiResult<MealPlan> = ApiResult.Success(sampleMealPlan)
    var generateResult: ApiResult<JobAcceptedResponse> = ApiResult.Success(JobAcceptedResponse("job-1"))
    var jobResults: ArrayDeque<ApiResult<Job>> = ArrayDeque()
    var acceptResult: ApiResult<Proposal> = ApiResult.Success(sampleProposal(status = ProposalStatus.ACCEPTED))
    var rejectResult: ApiResult<Proposal> = ApiResult.Success(sampleProposal(status = ProposalStatus.REJECTED))
    var createListResult: ApiResult<GroceryList> = ApiResult.Success(sampleGroceryList)

    var updateMealGate: CompletableDeferred<Unit>? = null
    var acceptGate: CompletableDeferred<Unit>? = null
    var rejectGate: CompletableDeferred<Unit>? = null
    var createListGate: CompletableDeferred<Unit>? = null

    var mealPlanRequests: Int = 0
    val targetsRequests: MutableList<Pair<String, String>> = mutableListOf()
    val recipeRequests: MutableList<String> = mutableListOf()
    val recipesRequests: Int get() = recipesRequestsCount
    private var recipesRequestsCount: Int = 0
    var profileRequests: Int = 0
    val proposalRequests: Int get() = proposalRequestsCount
    private var proposalRequestsCount: Int = 0
    val updateMealCalls: MutableList<UpdateMealCall> = mutableListOf()
    val generateCalls: MutableList<String> = mutableListOf()
    val jobCalls: MutableList<String> = mutableListOf()
    val acceptCalls: MutableList<String> = mutableListOf()
    val rejectCalls: MutableList<String> = mutableListOf()
    val createListCalls: MutableList<Pair<String, String>> = mutableListOf()

    override fun nextMealPlan(): Flow<Loadable<MealPlan>> = flowOf(nextMealPlanValue)

    override fun mealPlan(): Flow<Loadable<MealPlan>> = flow {
        mealPlanRequests++
        emit(mealPlanValue)
    }

    override fun targets(from: String, to: String): Flow<Loadable<NutritionTargetsResponse>> = flow {
        targetsRequests.add(from to to)
        emit(targetsValue)
    }

    override fun activePlan(): Flow<Loadable<TrainingPlan>> = flowOf(activePlanValue)

    override fun recipe(id: String): Flow<Loadable<Recipe>> = flow {
        recipeRequests.add(id)
        emit(recipeValues[id] ?: Loadable.Error(LoadErrorKind.API, message = "Recipe missing"))
    }

    override fun recipes(): Flow<Loadable<RecipeListResponse>> = flow {
        recipesRequestsCount++
        emit(recipesValue)
    }

    override fun profile(): Flow<Loadable<MeResponse>> = flow {
        profileRequests++
        emit(profileValue)
    }

    override fun pendingMealPlanProposals(): Flow<Loadable<ProposalListResponse>> = flow {
        proposalRequestsCount++
        emit(proposalsValue)
    }

    override suspend fun updateMeal(
        planId: String,
        date: String,
        slot: MealSlot,
        recipeId: String,
        servings: Double?
    ): ApiResult<MealPlan> {
        updateMealCalls.add(UpdateMealCall(planId, date, slot, recipeId, servings))
        updateMealGate?.await()
        return updateMealResult
    }

    override suspend fun generateMealPlan(weekStart: String): ApiResult<JobAcceptedResponse> {
        generateCalls.add(weekStart)
        return generateResult
    }

    override suspend fun job(id: String): ApiResult<Job> {
        jobCalls.add(id)
        return if (jobResults.size > 1) {
            jobResults.removeFirst()
        } else {
            jobResults.firstOrNull()
                ?: ApiResult.Success(sampleJob(status = JobStatus.SUCCEEDED))
        }
    }

    override suspend fun acceptProposal(id: String): ApiResult<Proposal> {
        acceptCalls.add(id)
        acceptGate?.await()
        return acceptResult
    }

    override suspend fun rejectProposal(id: String): ApiResult<Proposal> {
        rejectCalls.add(id)
        rejectGate?.await()
        return rejectResult
    }

    override suspend fun createGroceryList(title: String, mealPlanId: String): ApiResult<GroceryList> {
        createListCalls.add(title to mealPlanId)
        createListGate?.await()
        return createListResult
    }
}

@OptIn(ExperimentalCoroutinesApi::class)
internal fun runFuelTest(block: suspend TestScope.() -> Unit) = runTest {
    Dispatchers.setMain(UnconfinedTestDispatcher(testScheduler))
    try {
        block()
    } finally {
        Dispatchers.resetMain()
    }
}
