package nz.fuelstride.app.feature.fuel

import androidx.lifecycle.ViewModel
import androidx.lifecycle.viewModelScope
import java.time.LocalDate
import kotlinx.coroutines.ExperimentalCoroutinesApi
import kotlinx.coroutines.Job
import kotlinx.coroutines.flow.Flow
import kotlinx.coroutines.flow.MutableStateFlow
import kotlinx.coroutines.flow.SharingStarted
import kotlinx.coroutines.flow.StateFlow
import kotlinx.coroutines.flow.asStateFlow
import kotlinx.coroutines.flow.combine
import kotlinx.coroutines.flow.distinctUntilChanged
import kotlinx.coroutines.flow.filterNot
import kotlinx.coroutines.flow.flatMapLatest
import kotlinx.coroutines.flow.flowOf
import kotlinx.coroutines.flow.map
import kotlinx.coroutines.flow.stateIn
import kotlinx.coroutines.flow.update
import kotlinx.coroutines.launch
import nz.fuelstride.core.isNoPlan
import nz.fuelstride.core.model.DayType
import nz.fuelstride.core.model.EnergyUnit
import nz.fuelstride.core.model.MeResponse
import nz.fuelstride.core.model.MealPlan
import nz.fuelstride.core.model.MealSlot
import nz.fuelstride.core.model.NutritionTargets
import nz.fuelstride.core.model.NutritionTargetsResponse
import nz.fuelstride.core.model.Recipe
import nz.fuelstride.core.model.RecipeListResponse
import nz.fuelstride.core.network.ApiResult
import nz.fuelstride.core.repository.LoadErrorKind
import nz.fuelstride.core.repository.Loadable

private const val DEFAULT_PLAN_ERROR = "Could not load your meal plan. Try again."
private const val DEFAULT_RECIPE_ERROR = "Could not load recipes. Try again."

/** An accepted week the Fuel screen can show: this week's, or a later one. */
internal data class FuelWeek(val planId: String, val label: String)

internal data class FuelDay(val date: String, val dayLabel: String, val dateLabel: String, val hasMeals: Boolean)

internal sealed interface MealRecipe {
    data object Loading : MealRecipe
    data object Offline : MealRecipe
    data class Unavailable(val message: String) : MealRecipe
    data class Ready(val recipe: Recipe) : MealRecipe
}

internal data class MealCard(
    val slot: MealSlot,
    val slotLabel: String,
    val recipeId: String,
    /** One person's portions: what the card and its kilojoules show. */
    val servings: Double,
    val recipe: MealRecipe,
    val householdSize: Int = 1
) {
    /** The portions to cook for the household, which is what the grocery list buys. */
    val cookServings: Double get() = servings * householdSize
}

internal sealed interface GroceryAction {
    data object Idle : GroceryAction
    data object Submitting : GroceryAction
    data class Success(val listTitle: String) : GroceryAction
    data object SavedOffline : GroceryAction
}

internal data class FuelContent(
    val planId: String,
    val weekStart: String,
    val days: List<FuelDay>,
    val selectedDate: String,
    val targets: NutritionTargets?,
    val meals: List<MealCard>,
    val energyUnit: EnergyUnit,
    val groceryAction: GroceryAction = GroceryAction.Idle,
    val message: String? = null,
    val messageIsError: Boolean = false,
    val tomorrowType: DayType? = null,
    /** There is no active training plan, so a day without training is not a rest day. */
    val noPlan: Boolean = false,
    /** The accepted weeks; more than one puts a week switcher over the day strip. */
    val weeks: List<FuelWeek> = emptyList()
)

internal sealed interface FuelUiState {
    data object Loading : FuelUiState
    data object Empty : FuelUiState
    data class Error(val message: String) : FuelUiState
    data object Offline : FuelUiState
    data class Content(val content: FuelContent, val isStale: Boolean) : FuelUiState
}

internal sealed interface SwapUiState {
    val date: String
    val slot: MealSlot
    val slotLabel: String
    val energyUnit: EnergyUnit

    data class Loading(
        override val date: String,
        override val slot: MealSlot,
        override val slotLabel: String,
        override val energyUnit: EnergyUnit
    ) : SwapUiState

    data class Empty(
        override val date: String,
        override val slot: MealSlot,
        override val slotLabel: String,
        override val energyUnit: EnergyUnit
    ) : SwapUiState

    data class Error(
        override val date: String,
        override val slot: MealSlot,
        override val slotLabel: String,
        override val energyUnit: EnergyUnit,
        val message: String
    ) : SwapUiState

    data class Offline(
        override val date: String,
        override val slot: MealSlot,
        override val slotLabel: String,
        override val energyUnit: EnergyUnit
    ) : SwapUiState

    @Suppress("LongParameterList")
    data class Content(
        override val date: String,
        override val slot: MealSlot,
        override val slotLabel: String,
        override val energyUnit: EnergyUnit,
        val recipes: List<Recipe>,
        val isStale: Boolean,
        val submittingRecipeId: String? = null,
        val errorMessage: String? = null
    ) : SwapUiState
}

private data class ActionState(
    val grocery: GroceryAction = GroceryAction.Idle,
    val message: String? = null,
    val messageIsError: Boolean = false,
    /** The week it was done on: it says nothing about the other one. */
    val planId: String? = null
)

private data class UiInputs(val selectedDate: String?, val action: ActionState, val noPlan: Boolean)

@OptIn(ExperimentalCoroutinesApi::class)
@Suppress("TooManyFunctions")
internal class FuelViewModel(
    private val repository: FuelRepository,
    private val today: () -> LocalDate = { LocalDate.now(NewZealandZone) }
) : ViewModel() {
    private val refreshTrigger = MutableStateFlow(0)
    private val recipeReload = MutableStateFlow(0)
    private val selectedDate = MutableStateFlow<String?>(null)
    private val actionState = MutableStateFlow(ActionState())
    private val _swap = MutableStateFlow<SwapUiState?>(null)
    private var swapJob: Job? = null

    val swap: StateFlow<SwapUiState?> = _swap.asStateFlow()

    private val planFlow: StateFlow<Loadable<MealPlan>> =
        refreshTrigger.flatMapLatest { repository.mealPlan() }
            .stateIn(viewModelScope, SharingStarted.Eagerly, Loadable.Loading)

    // Having no next week is the usual answer, so it never holds back or fails the screen.
    private val nextPlanFlow: StateFlow<Loadable<MealPlan>> =
        refreshTrigger.flatMapLatest { repository.nextMealPlan() }
            .stateIn(viewModelScope, SharingStarted.Eagerly, Loadable.Loading)

    private val plansFlow: Flow<List<MealPlan>> = combine(planFlow, nextPlanFlow) { current, next ->
        listOfNotNull((current as? Loadable.Content)?.data, (next as? Loadable.Content)?.data)
    }.distinctUntilChanged()

    private val targetsFlow: Flow<Loadable<NutritionTargetsResponse>> = plansFlow.flatMapLatest { plans ->
        if (plans.isEmpty()) {
            flowOf(Loadable.Loading)
        } else {
            repository.targets(plans.first().weekStart, weekEnd(plans.last().weekStart))
        }
    }

    private val recipesFlow: Flow<Map<String, Loadable<Recipe>>> =
        combine(plansFlow, recipeReload) { plans, _ -> plans }.flatMapLatest { plans ->
            val ids = plans.flatMap { plan -> plan.days }
                .flatMap { day -> day.meals }
                .map { meal -> meal.recipeId }
                .distinct()
            if (ids.isEmpty()) {
                flowOf(emptyMap())
            } else {
                combine(ids.map { id -> recipeEntry(id) }) { entries ->
                    entries.toMap()
                }
            }
        }

    private val noPlanFlow: Flow<Boolean> =
        refreshTrigger.flatMapLatest { repository.activePlan() }
            // No day is named until the plan is answered, or "Rest day" would flash first.
            .filterNot { it is Loadable.Loading }
            .map { it.isNoPlan() }

    private val inputsFlow = combine(selectedDate, actionState, noPlanFlow) { date, action, noPlan ->
        UiInputs(date, action, noPlan)
    }

    private val weeksFlow = combine(planFlow, nextPlanFlow) { current, next -> current to next }

    val state: StateFlow<FuelUiState> = combine(
        weeksFlow,
        targetsFlow,
        recipesFlow,
        repository.profile(),
        inputsFlow
    ) { (plan, next), targets, recipes, profile, inputs ->
        buildState(plan, next, targets, recipes, profile, inputs)
    }.stateIn(viewModelScope, SharingStarted.Eagerly, FuelUiState.Loading)

    private fun recipeEntry(id: String): Flow<Pair<String, Loadable<Recipe>>> =
        repository.recipe(id).map { loadable -> id to loadable }

    fun selectDate(date: String) {
        selectedDate.value = date
    }

    /** Turns the day strip to another accepted week, on today or its first day with meals. */
    fun selectWeek(planId: String) {
        val plans = listOf(planFlow.value, nextPlanFlow.value).mapNotNull { (it as? Loadable.Content)?.data }
        val plan = plans.firstOrNull { it.id == planId } ?: return
        selectedDate.value = openingDate(plan, plans)
    }

    /** Only days the week is shown for: a date it shares with the next week belongs to that one. */
    private fun openingDate(plan: MealPlan, plans: List<MealPlan>): String {
        val shown = shownDates(plan, plans)
        val planned = plan.days.filter { it.meals.isNotEmpty() && it.date in shown }.map { it.date }.sorted()
        return today().toString().takeIf { it in planned } ?: planned.firstOrNull() ?: plan.weekStart
    }

    fun refresh() {
        refreshTrigger.update { it + 1 }
    }

    init {
        viewModelScope.launch { repository.planChanges().collect { refresh() } }
    }

    fun retryRecipe() {
        recipeReload.update { it + 1 }
    }

    fun addWeekToGroceryList() {
        val current = (state.value as? FuelUiState.Content)?.content ?: return
        val action = current.groceryAction
        val alreadyHandled = action is GroceryAction.Submitting ||
            action is GroceryAction.Success ||
            action is GroceryAction.SavedOffline
        if (alreadyHandled) return
        val planId = current.planId
        actionState.value = ActionState(grocery = GroceryAction.Submitting, planId = planId)
        viewModelScope.launch {
            val result = repository.createGroceryList(groceryListTitle(current.weekStart), current.planId)
            actionState.value = when (result) {
                is ApiResult.Success -> ActionState(
                    planId = planId,
                    grocery = GroceryAction.Success(result.data.title),
                    message = "Added this week to your grocery list.",
                    messageIsError = false
                )

                is ApiResult.Offline -> ActionState(
                    planId = planId,
                    grocery = GroceryAction.SavedOffline,
                    message = "Saved offline. Your grocery list will sync when you're back online.",
                    messageIsError = false
                )

                is ApiResult.Error -> ActionState(message = result.message, messageIsError = true, planId = planId)
            }
        }
    }

    fun openSwap(date: String, slot: MealSlot) {
        val label = mealSlotLabel(slot)
        val unit = (state.value as? FuelUiState.Content)?.content?.energyUnit ?: EnergyUnit.KJ
        swapJob?.cancel()
        _swap.value = SwapUiState.Loading(date, slot, label, unit)
        swapJob = viewModelScope.launch {
            repository.recipes().collect { loadable ->
                val current = _swap.value ?: return@collect
                if (current.date != date || current.slot != slot) return@collect
                _swap.value = mapSwapLoadable(loadable, date, slot, label, unit)
            }
        }
    }

    fun dismissSwap() {
        swapJob?.cancel()
        swapJob = null
        _swap.value = null
    }

    fun retrySwap() {
        val current = _swap.value ?: return
        openSwap(current.date, current.slot)
    }

    @Suppress("ReturnCount")
    fun selectSwapRecipe(recipeId: String) {
        val current = _swap.value as? SwapUiState.Content ?: return
        if (current.submittingRecipeId != null) return
        val content = (state.value as? FuelUiState.Content)?.content ?: return
        val servings = content.meals.firstOrNull { it.slot == current.slot }?.servings ?: 1.0
        swapJob?.cancel()
        _swap.value = current.copy(submittingRecipeId = recipeId, errorMessage = null)
        val title = current.recipes.firstOrNull { it.id == recipeId }?.title ?: "the new recipe"
        viewModelScope.launch {
            val result = repository.updateMeal(
                planId = content.planId,
                date = current.date,
                slot = current.slot,
                recipeId = recipeId,
                servings = servings
            )
            when (result) {
                is ApiResult.Success -> finishSwap("Swapped ${current.slotLabel.lowercase()} to $title.")
                is ApiResult.Offline -> finishSwap("Swap saved offline. It will sync when you're back online.")
                is ApiResult.Error -> updateSwapError(result.message)
            }
        }
    }

    private fun finishSwap(message: String) {
        swapJob = null
        _swap.value = null
        val planId = (state.value as? FuelUiState.Content)?.content?.planId
        actionState.value = ActionState(message = message, planId = planId)
        refreshTrigger.update { it + 1 }
    }

    private fun updateSwapError(message: String) {
        val latest = _swap.value as? SwapUiState.Content ?: return
        _swap.value = latest.copy(submittingRecipeId = null, errorMessage = message)
    }

    private fun mapSwapLoadable(
        loadable: Loadable<RecipeListResponse>,
        date: String,
        slot: MealSlot,
        label: String,
        unit: EnergyUnit
    ): SwapUiState = when (loadable) {
        Loadable.Loading -> SwapUiState.Loading(date, slot, label, unit)

        Loadable.Empty -> SwapUiState.Empty(date, slot, label, unit)

        is Loadable.Error -> if (loadable.kind == LoadErrorKind.OFFLINE) {
            SwapUiState.Offline(date, slot, label, unit)
        } else {
            SwapUiState.Error(date, slot, label, unit, loadable.message ?: DEFAULT_RECIPE_ERROR)
        }

        is Loadable.Content -> if (loadable.data.items.isEmpty()) {
            SwapUiState.Empty(date, slot, label, unit)
        } else {
            SwapUiState.Content(date, slot, label, unit, loadable.data.items, loadable.isStale)
        }
    }

    @Suppress("LongParameterList")
    private fun buildState(
        plan: Loadable<MealPlan>,
        next: Loadable<MealPlan>,
        targets: Loadable<NutritionTargetsResponse>,
        recipes: Map<String, Loadable<Recipe>>,
        profile: Loadable<MeResponse>,
        inputs: UiInputs
    ): FuelUiState = when (plan) {
        Loadable.Loading -> FuelUiState.Loading

        Loadable.Empty -> FuelUiState.Empty

        is Loadable.Error -> if (plan.kind == LoadErrorKind.OFFLINE) {
            FuelUiState.Offline
        } else {
            FuelUiState.Error(plan.message ?: DEFAULT_PLAN_ERROR)
        }

        is Loadable.Content -> contentState(plan, next as? Loadable.Content, targets, recipes, profile, inputs)
    }

    private fun contentState(
        plan: Loadable.Content<MealPlan>,
        next: Loadable.Content<MealPlan>?,
        targets: Loadable<NutritionTargetsResponse>,
        recipes: Map<String, Loadable<Recipe>>,
        profile: Loadable<MeResponse>,
        inputs: UiInputs
    ): FuelUiState {
        val plans = listOfNotNull(plan.data, next?.data).filter { week -> week.days.any { it.meals.isNotEmpty() } }
        if (plans.isEmpty()) return FuelUiState.Empty
        // Offline after Monday, the saved "next" week is the one that holds today.
        val data = plans.firstOrNull { inputs.selectedDate in shownDates(it, plans) }
            ?: plans.firstOrNull { today().toString() in shownDates(it, plans) }
            ?: plans.first()
        val plannedDays = data.days.filter { day -> day.meals.isNotEmpty() }
        val dates = shownDates(data, plans)
        val date = inputs.selectedDate?.takeIf { dates.contains(it) } ?: openingDate(data, plans)
        val action = inputs.action.takeIf { it.planId == data.id } ?: ActionState()
        val targetsContent = targets as? Loadable.Content
        val dayTargets = targetsContent?.data?.targets?.firstOrNull { it.date == date }
        val tomorrow = LocalDate.parse(date).plusDays(1).toString()
        val tomorrowType = targetsContent?.data?.targets?.firstOrNull { it.date == tomorrow }?.dayType
        val energyUnit = (profile as? Loadable.Content)?.data?.profile?.energyUnit ?: EnergyUnit.KJ
        val content = FuelContent(
            planId = data.id,
            weekStart = data.weekStart,
            days = dates.map { plannedDate ->
                FuelDay(
                    date = plannedDate,
                    dayLabel = dayLabel(plannedDate),
                    dateLabel = dayOfMonthLabel(plannedDate),
                    hasMeals = plannedDays.any { it.date == plannedDate }
                )
            },
            selectedDate = date,
            targets = dayTargets,
            meals = mealsFor(data, date, recipes, (profile as? Loadable.Content)?.data?.profile?.householdSize ?: 1),
            energyUnit = energyUnit,
            groceryAction = action.grocery,
            message = action.message,
            messageIsError = action.messageIsError,
            weeks = plans.map { FuelWeek(it.id, weekLabel(it.weekStart, today())) },
            tomorrowType = tomorrowType,
            noPlan = inputs.noPlan
        )
        val isStale = plan.isStale || next?.isStale == true || targetsContent?.isStale == true
        return FuelUiState.Content(content, isStale)
    }

    private fun mealsFor(
        plan: MealPlan,
        date: String,
        recipes: Map<String, Loadable<Recipe>>,
        householdSize: Int
    ): List<MealCard> = plan.days.firstOrNull { it.date == date }?.meals.orEmpty()
        .sortedBy { meal -> meal.slot.ordinal }
        .map { meal ->
            MealCard(
                slot = meal.slot,
                slotLabel = mealSlotLabel(meal.slot),
                recipeId = meal.recipeId,
                servings = meal.servings,
                recipe = recipeState(recipes[meal.recipeId]),
                householdSize = householdSize
            )
        }

    private fun recipeState(loadable: Loadable<Recipe>?): MealRecipe = when (loadable) {
        null, Loadable.Loading -> MealRecipe.Loading

        Loadable.Empty -> MealRecipe.Unavailable("This recipe isn't available.")

        is Loadable.Error -> if (loadable.kind == LoadErrorKind.OFFLINE) {
            MealRecipe.Offline
        } else {
            MealRecipe.Unavailable(loadable.message ?: "Recipe details aren't available right now.")
        }

        is Loadable.Content -> MealRecipe.Ready(loadable.data)
    }
}
