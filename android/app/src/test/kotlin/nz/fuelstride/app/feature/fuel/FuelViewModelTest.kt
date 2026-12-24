@file:OptIn(kotlinx.coroutines.ExperimentalCoroutinesApi::class)

package nz.fuelstride.app.feature.fuel

import app.cash.turbine.test
import java.time.LocalDate
import kotlinx.coroutines.CompletableDeferred
import kotlinx.coroutines.test.advanceUntilIdle
import nz.fuelstride.core.model.EnergyUnit
import nz.fuelstride.core.model.ErrorCode
import nz.fuelstride.core.model.MeResponse
import nz.fuelstride.core.model.MealPlanDay
import nz.fuelstride.core.model.MealPlanMeal
import nz.fuelstride.core.model.MealSlot
import nz.fuelstride.core.network.ApiResult
import nz.fuelstride.core.repository.LoadErrorKind
import nz.fuelstride.core.repository.Loadable
import org.junit.Assert.assertEquals
import org.junit.Assert.assertFalse
import org.junit.Assert.assertNotNull
import org.junit.Assert.assertNull
import org.junit.Assert.assertTrue
import org.junit.Test

class FuelViewModelTest {
    @Test
    fun showsLoadingWhileTheMealPlanLoads() = runFuelTest {
        val repository = FakeFuelRepository().apply { mealPlanValue = Loadable.Loading }
        val viewModel = FuelViewModel(repository, today = { testToday })
        assertEquals(FuelUiState.Loading, viewModel.state.value)
    }

    @Test
    fun showsEmptyWhenThereIsNoMealPlan() = runFuelTest {
        val repository = FakeFuelRepository().apply { mealPlanValue = Loadable.Empty }
        val viewModel = FuelViewModel(repository, today = { testToday })
        assertEquals(FuelUiState.Empty, viewModel.state.value)
    }

    @Test
    fun showsEmptyWhenThePlanHasNoMeals() = runFuelTest {
        val emptyPlan = sampleMealPlan.copy(days = emptyList())
        val repository = FakeFuelRepository().apply {
            mealPlanValue = Loadable.Content(emptyPlan, isStale = false)
        }
        val viewModel = FuelViewModel(repository, today = { testToday })
        assertEquals(FuelUiState.Empty, viewModel.state.value)
    }

    @Test
    fun saysThereIsNoPlanOnlyOnceTheServerHasSaidSo() = runFuelTest {
        val noPlan = Loadable.Error(LoadErrorKind.API, ErrorCode.NOT_FOUND)
        val offline = Loadable.Error(LoadErrorKind.OFFLINE)
        listOf(noPlan to true, offline to false).forEach { (plan, expected) ->
            val repository = FakeFuelRepository().apply { activePlanValue = plan }
            val viewModel = FuelViewModel(repository, today = { testToday })
            assertEquals(expected, (viewModel.state.value as FuelUiState.Content).content.noPlan)
        }
    }

    @Test
    fun waitsForThePlanAnswerBeforeNamingTheDay() = runFuelTest {
        val repository = FakeFuelRepository().apply { activePlanValue = Loadable.Loading }
        val viewModel = FuelViewModel(repository, today = { testToday })
        assertEquals(FuelUiState.Loading, viewModel.state.value)
    }

    @Test
    fun showsTheApiErrorMessage() = runFuelTest {
        val repository = FakeFuelRepository().apply {
            mealPlanValue = Loadable.Error(LoadErrorKind.API, ErrorCode.INTERNAL_ERROR, "Server unavailable")
        }
        val viewModel = FuelViewModel(repository, today = { testToday })
        assertEquals(FuelUiState.Error("Server unavailable"), viewModel.state.value)
    }

    @Test
    fun usesAFallbackErrorMessage() = runFuelTest {
        val repository = FakeFuelRepository().apply {
            mealPlanValue = Loadable.Error(LoadErrorKind.API)
        }
        val viewModel = FuelViewModel(repository, today = { testToday })
        assertEquals(FuelUiState.Error("Could not load your meal plan. Try again."), viewModel.state.value)
    }

    @Test
    fun showsOfflineWhenTheApiCannotBeReached() = runFuelTest {
        val repository = FakeFuelRepository().apply {
            mealPlanValue = Loadable.Error(LoadErrorKind.OFFLINE)
        }
        val viewModel = FuelViewModel(repository, today = { testToday })
        assertEquals(FuelUiState.Offline, viewModel.state.value)
    }

    @Test
    fun mapsThePlanTargetsAndRecipesForToday() = runFuelTest {
        val repository = FakeFuelRepository()
        val viewModel = FuelViewModel(repository, today = { testToday })
        val state = viewModel.state.value as FuelUiState.Content
        val content = state.content
        assertFalse(state.isStale)
        assertEquals("plan-1", content.planId)
        assertEquals("2026-12-21", content.selectedDate)
        assertEquals(7, content.days.size)
        assertEquals("Mon", content.days.first().dayLabel)
        assertEquals("21", content.days.first().dateLabel)
        assertTrue(content.days[0].hasMeals)
        assertFalse(content.days[2].hasMeals)
        assertEquals(4, content.meals.size)
        assertEquals(
            listOf(MealSlot.BREAKFAST, MealSlot.LUNCH, MealSlot.DINNER, MealSlot.SNACK),
            content.meals.map { it.slot }
        )
        assertEquals("Breakfast", content.meals[0].slotLabel)
        assertEquals(MealRecipe.Ready(oatsRecipe), content.meals[0].recipe)
        assertEquals("Lunch", content.meals[1].slotLabel)
        assertEquals(MealRecipe.Ready(toastRecipe), content.meals[1].recipe)
        assertEquals("Dinner", content.meals[2].slotLabel)
        assertEquals(MealRecipe.Ready(dinnerRecipe), content.meals[2].recipe)
        assertEquals("Snack", content.meals[3].slotLabel)
        assertEquals(MealRecipe.Ready(snackRecipe), content.meals[3].recipe)
        assertEquals(1.0, content.meals[0].servings, 0.0001)
        // A household of two cooks two portions; the card still shows one person's.
        assertEquals(2.0, content.meals[0].cookServings, 0.0001)
        assertEquals(11_500.0, content.targets?.energyKJ ?: 0.0, 0.0001)
        assertEquals(EnergyUnit.KJ, content.energyUnit)
        assertEquals(listOf("2026-12-21" to "2026-12-27"), repository.targetsRequests)
    }

    @Test
    fun defaultsToTheFirstPlannedDayWhenTodayIsOutsideThePlan() = runFuelTest {
        val repository = FakeFuelRepository()
        val viewModel = FuelViewModel(repository, today = { java.time.LocalDate.parse("2027-01-05") })
        val content = (viewModel.state.value as FuelUiState.Content).content
        assertEquals("2026-12-21", content.selectedDate)
    }

    @Test
    fun selectingADayUpdatesTargetsAndMeals() = runFuelTest {
        val repository = FakeFuelRepository()
        val viewModel = FuelViewModel(repository, today = { testToday })
        viewModel.selectDate("2026-12-22")
        val content = (viewModel.state.value as FuelUiState.Content).content
        assertEquals("2026-12-22", content.selectedDate)
        assertEquals(MealSlot.LUNCH, content.meals.single().slot)
        assertEquals(MealRecipe.Ready(toastRecipe), content.meals.single().recipe)
        assertEquals(2.0, content.meals.single().servings, 0.0001)
        assertEquals(9_000.0, content.targets?.energyKJ ?: 0.0, 0.0001)
    }

    @Test
    fun selectingADayWithoutMealsShowsNoMeals() = runFuelTest {
        val repository = FakeFuelRepository()
        val viewModel = FuelViewModel(repository, today = { testToday })
        viewModel.selectDate("2026-12-23")
        val content = (viewModel.state.value as FuelUiState.Content).content
        assertEquals("2026-12-23", content.selectedDate)
        assertTrue(content.meals.isEmpty())
        assertNull(content.targets)
    }

    @Test
    fun passesThroughStaleDataFromThePlanOrTargets() = runFuelTest {
        val stalePlan = FakeFuelRepository().apply {
            mealPlanValue = Loadable.Content(sampleMealPlan, isStale = true)
        }
        assertTrue((FuelViewModel(stalePlan, today = { testToday }).state.value as FuelUiState.Content).isStale)
        val staleTargets = FakeFuelRepository().apply {
            targetsValue = Loadable.Content(sampleTargetsResponse, isStale = true)
        }
        assertTrue((FuelViewModel(staleTargets, today = { testToday }).state.value as FuelUiState.Content).isStale)
    }

    @Test
    fun keepsEveryMealOfAFullDistinctDay() = runFuelTest {
        val plan = sampleMealPlan.copy(
            days = listOf(
                MealPlanDay(
                    date = "2026-12-21",
                    meals = listOf(
                        MealPlanMeal(slot = MealSlot.SNACK, recipeId = snackRecipe.id, servings = 1.0),
                        MealPlanMeal(slot = MealSlot.DINNER, recipeId = dinnerRecipe.id, servings = 1.0),
                        MealPlanMeal(slot = MealSlot.BREAKFAST, recipeId = oatsRecipe.id, servings = 1.0),
                        MealPlanMeal(slot = MealSlot.LUNCH, recipeId = toastRecipe.id, servings = 1.0)
                    )
                )
            )
        )
        val fresh = FakeFuelRepository().apply {
            mealPlanValue = Loadable.Content(plan, isStale = false)
        }
        val viewModel = FuelViewModel(fresh, today = { testToday })
        val content = (viewModel.state.value as FuelUiState.Content).content
        assertEquals(4, content.meals.size)
        assertEquals(4, content.meals.map { it.recipeId }.distinct().size)
        assertEquals(
            listOf(oatsRecipe.title, toastRecipe.title, dinnerRecipe.title, snackRecipe.title),
            content.meals.map { (it.recipe as MealRecipe.Ready).recipe.title }
        )
    }

    @Test
    fun showsLoadingWhileARecipeLoads() = runFuelTest {
        val repository = FakeFuelRepository().apply {
            recipeValues["recipe-oats"] = Loadable.Loading
        }
        val viewModel = FuelViewModel(repository, today = { testToday })
        val content = (viewModel.state.value as FuelUiState.Content).content
        assertEquals(MealRecipe.Loading, content.meals[0].recipe)
        assertNotNull(content.meals[0].recipeId)
    }

    @Test
    fun showsARecipeFailureAndRetriesIt() = runFuelTest {
        val repository = FakeFuelRepository().apply {
            recipeValues["recipe-oats"] = Loadable.Error(LoadErrorKind.API, message = "Recipes unavailable")
        }
        val viewModel = FuelViewModel(repository, today = { testToday })
        val failed = (viewModel.state.value as FuelUiState.Content).content
        assertEquals(MealRecipe.Unavailable("Recipes unavailable"), failed.meals[0].recipe)
        repository.recipeValues["recipe-oats"] = Loadable.Content(oatsRecipe, isStale = false)
        viewModel.retryRecipe()
        val retried = (viewModel.state.value as FuelUiState.Content).content
        assertEquals(MealRecipe.Ready(oatsRecipe), retried.meals[0].recipe)
        assertTrue(repository.recipeRequests.count { it == "recipe-oats" } >= 2)
    }

    @Test
    fun showsAnOfflineRecipeState() = runFuelTest {
        val repository = FakeFuelRepository().apply {
            recipeValues["recipe-oats"] = Loadable.Error(LoadErrorKind.OFFLINE)
        }
        val viewModel = FuelViewModel(repository, today = { testToday })
        val content = (viewModel.state.value as FuelUiState.Content).content
        assertEquals(MealRecipe.Offline, content.meals[0].recipe)
    }

    @Test
    fun usesTheProfilesEnergyUnit() = runFuelTest {
        val repository = FakeFuelRepository().apply {
            profileValue = Loadable.Content(
                MeResponse(sampleUser, sampleProfile(EnergyUnit.KCAL)),
                isStale = false
            )
        }
        val viewModel = FuelViewModel(repository, today = { testToday })
        val content = (viewModel.state.value as FuelUiState.Content).content
        assertEquals(EnergyUnit.KCAL, content.energyUnit)
    }

    @Test
    fun refreshesWhenAsked() = runFuelTest {
        val repository = FakeFuelRepository()
        val viewModel = FuelViewModel(repository, today = { testToday })
        assertEquals(1, repository.mealPlanRequests)
        viewModel.refresh()
        assertEquals(2, repository.mealPlanRequests)
    }

    @Test
    fun addsTheWeekToAGroceryList() = runFuelTest {
        val repository = FakeFuelRepository()
        val viewModel = FuelViewModel(repository, today = { testToday })
        viewModel.addWeekToGroceryList()
        advanceUntilIdle()
        assertEquals(
            listOf("Meal plan week of 21/12/2026" to "plan-1"),
            repository.createListCalls
        )
        val content = (viewModel.state.value as FuelUiState.Content).content
        assertEquals(GroceryAction.Success("Meal plan week of 21/12/2026"), content.groceryAction)
        assertEquals("Added this week to your grocery list.", content.message)
        assertFalse(content.messageIsError)
        viewModel.addWeekToGroceryList()
        advanceUntilIdle()
        assertEquals(1, repository.createListCalls.size)
    }

    @Test
    fun showsSubmittingWhileAddingToAGroceryList() = runFuelTest {
        val gate = CompletableDeferred<Unit>()
        val repository = FakeFuelRepository().apply { createListGate = gate }
        val viewModel = FuelViewModel(repository, today = { testToday })
        viewModel.addWeekToGroceryList()
        val submitting = (viewModel.state.value as FuelUiState.Content).content
        assertEquals(GroceryAction.Submitting, submitting.groceryAction)
        gate.complete(Unit)
        advanceUntilIdle()
        val done = (viewModel.state.value as FuelUiState.Content).content
        assertTrue(done.groceryAction is GroceryAction.Success)
    }

    @Test
    fun savesGroceryListOffline() = runFuelTest {
        val repository = FakeFuelRepository().apply { createListResult = ApiResult.Offline }
        val viewModel = FuelViewModel(repository, today = { testToday })
        viewModel.addWeekToGroceryList()
        advanceUntilIdle()
        val content = (viewModel.state.value as FuelUiState.Content).content
        assertEquals(GroceryAction.SavedOffline, content.groceryAction)
        assertEquals("Saved offline. Your grocery list will sync when you're back online.", content.message)
        viewModel.addWeekToGroceryList()
        advanceUntilIdle()
        assertEquals(1, repository.createListCalls.size)
    }

    @Test
    fun showsGroceryListErrors() = runFuelTest {
        val repository = FakeFuelRepository().apply {
            createListResult = ApiResult.Error(ErrorCode.VALIDATION_ERROR, "A list with that name already exists.")
        }
        val viewModel = FuelViewModel(repository, today = { testToday })
        viewModel.addWeekToGroceryList()
        advanceUntilIdle()
        val content = (viewModel.state.value as FuelUiState.Content).content
        assertEquals(GroceryAction.Idle, content.groceryAction)
        assertEquals("A list with that name already exists.", content.message)
        assertTrue(content.messageIsError)
    }

    @Test
    fun turnsToNextWeekAndAddsThatWeeksList() = runFuelTest {
        val repository = FakeFuelRepository().apply {
            nextMealPlanValue = Loadable.Content(sampleNextMealPlan, isStale = false)
        }
        val viewModel = FuelViewModel(repository, today = { testToday })
        advanceUntilIdle()
        viewModel.addWeekToGroceryList()
        advanceUntilIdle()
        assertEquals(
            listOf("This week", "Next week"),
            (viewModel.state.value as FuelUiState.Content).content.weeks.map { it.label }
        )

        viewModel.selectWeek(sampleNextMealPlan.id)
        advanceUntilIdle()
        val next = (viewModel.state.value as FuelUiState.Content).content
        assertEquals(sampleNextMealPlan.id, next.planId)
        assertEquals("2026-12-29", next.selectedDate)
        assertEquals("2026-12-28", next.days.first().date)
        assertEquals(listOf(MealSlot.DINNER), next.meals.map { it.slot })
        // Adding this week says nothing about next week's list.
        assertEquals(GroceryAction.Idle, next.groceryAction)
        viewModel.addWeekToGroceryList()
        advanceUntilIdle()
        assertEquals(sampleNextMealPlan.id, repository.createListCalls.last().second)
    }

    @Test
    fun endsAWeekThatStartedMidWeekWhereTheNextBegins() = runFuelTest {
        val midWeek = sampleMealPlan.copy(
            weekStart = "2026-12-24",
            days = sampleMealPlan.days.take(1).map { it.copy(date = "2026-12-24") }
        )
        val repository = FakeFuelRepository().apply {
            mealPlanValue = Loadable.Content(midWeek, isStale = false)
            nextMealPlanValue = Loadable.Content(sampleNextMealPlan, isStale = false)
        }
        val viewModel = FuelViewModel(repository, today = { LocalDate.parse("2026-12-24") })
        advanceUntilIdle()
        val content = (viewModel.state.value as FuelUiState.Content).content
        assertEquals(listOf("2026-12-24", "2026-12-25", "2026-12-26", "2026-12-27"), content.days.map { it.date })
    }

    @Test
    fun opensTheEarlierWeekOnItsOwnDayWhenBothHaveMealsOnTheHandover() = runFuelTest {
        val midWeek = sampleMealPlan.copy(
            weekStart = "2026-12-24",
            days = listOf("2026-12-24", "2026-12-28").map { sampleMealPlan.days.first().copy(date = it) }
        )
        val next = sampleNextMealPlan.copy(
            days = sampleNextMealPlan.days.map { it.copy(date = "2026-12-28") }
        )
        val repository = FakeFuelRepository().apply {
            mealPlanValue = Loadable.Content(midWeek, isStale = false)
            nextMealPlanValue = Loadable.Content(next, isStale = false)
        }
        val viewModel = FuelViewModel(repository, today = { LocalDate.parse("2026-12-28") })
        advanceUntilIdle()
        viewModel.selectWeek(midWeek.id)
        advanceUntilIdle()
        val content = (viewModel.state.value as FuelUiState.Content).content
        assertEquals(midWeek.id, content.planId)
        assertEquals("2026-12-24", content.selectedDate)
    }

    @Test
    fun opensTheSwapSheetWithRecipes() = runFuelTest {
        val repository = FakeFuelRepository()
        val viewModel = FuelViewModel(repository, today = { testToday })
        viewModel.swap.test {
            assertNull(awaitItem())
            viewModel.openSwap("2026-12-21", MealSlot.BREAKFAST)
            assertTrue(awaitItem() is SwapUiState.Loading)
            val content = awaitItem() as SwapUiState.Content
            assertEquals("Breakfast", content.slotLabel)
            assertEquals(sampleRecipes, content.recipes)
            assertEquals(EnergyUnit.KJ, content.energyUnit)
            assertFalse(content.isStale)
            assertEquals(1, repository.recipesRequests)
        }
    }

    @Test
    fun swapSheetShowsLoading() = runFuelTest {
        val repository = FakeFuelRepository().apply { recipesValue = Loadable.Loading }
        val viewModel = FuelViewModel(repository, today = { testToday })
        viewModel.openSwap("2026-12-21", MealSlot.BREAKFAST)
        val swap = viewModel.swap.value
        assertTrue(swap is SwapUiState.Loading)
    }

    @Test
    fun swapSheetShowsEmptyWhenThereAreNoRecipes() = runFuelTest {
        val repository = FakeFuelRepository().apply {
            recipesValue = Loadable.Content(nz.fuelstride.core.model.RecipeListResponse(emptyList(), null), false)
        }
        val viewModel = FuelViewModel(repository, today = { testToday })
        viewModel.openSwap("2026-12-21", MealSlot.BREAKFAST)
        assertTrue(viewModel.swap.value is SwapUiState.Empty)
    }

    @Test
    fun swapSheetShowsErrorAndOffline() = runFuelTest {
        val errorRepo = FakeFuelRepository().apply {
            recipesValue = Loadable.Error(LoadErrorKind.API, message = "Recipes unavailable")
        }
        val errorVm = FuelViewModel(errorRepo, today = { testToday })
        errorVm.openSwap("2026-12-21", MealSlot.BREAKFAST)
        val error = errorVm.swap.value as SwapUiState.Error
        assertEquals("Recipes unavailable", error.message)

        val offlineRepo = FakeFuelRepository().apply {
            recipesValue = Loadable.Error(LoadErrorKind.OFFLINE)
        }
        val offlineVm = FuelViewModel(offlineRepo, today = { testToday })
        offlineVm.openSwap("2026-12-21", MealSlot.BREAKFAST)
        assertTrue(offlineVm.swap.value is SwapUiState.Offline)
    }

    @Test
    fun retryingTheSwapSheetReloadsRecipes() = runFuelTest {
        val repository = FakeFuelRepository().apply {
            recipesValue = Loadable.Error(LoadErrorKind.API, message = "Recipes unavailable")
        }
        val viewModel = FuelViewModel(repository, today = { testToday })
        viewModel.openSwap("2026-12-21", MealSlot.BREAKFAST)
        assertTrue(viewModel.swap.value is SwapUiState.Error)
        repository.recipesValue = Loadable.Content(
            nz.fuelstride.core.model.RecipeListResponse(sampleRecipes, null),
            isStale = true
        )
        viewModel.retrySwap()
        val content = viewModel.swap.value as SwapUiState.Content
        assertEquals(2, repository.recipesRequests)
        assertTrue(content.isStale)
    }

    @Test
    fun swappingAMealUpdatesItAndRefreshesThePlan() = runFuelTest {
        val repository = FakeFuelRepository()
        val viewModel = FuelViewModel(repository, today = { testToday })
        viewModel.openSwap("2026-12-21", MealSlot.BREAKFAST)
        val gate = CompletableDeferred<Unit>()
        repository.updateMealGate = gate
        viewModel.selectSwapRecipe("recipe-toast")
        val submitting = viewModel.swap.value as SwapUiState.Content
        assertEquals("recipe-toast", submitting.submittingRecipeId)
        gate.complete(Unit)
        advanceUntilIdle()
        assertEquals(
            listOf(UpdateMealCall("plan-1", "2026-12-21", MealSlot.BREAKFAST, "recipe-toast", 1.0)),
            repository.updateMealCalls
        )
        assertNull(viewModel.swap.value)
        val content = (viewModel.state.value as FuelUiState.Content).content
        assertEquals("Swapped breakfast to Avocado toast.", content.message)
        assertFalse(content.messageIsError)
        assertEquals(2, repository.mealPlanRequests)
    }

    @Test
    fun swapOfflineClosesTheSheetAndSaysItWillSync() = runFuelTest {
        val repository = FakeFuelRepository().apply { updateMealResult = ApiResult.Offline }
        val viewModel = FuelViewModel(repository, today = { testToday })
        viewModel.openSwap("2026-12-21", MealSlot.SNACK)
        viewModel.selectSwapRecipe("recipe-toast")
        advanceUntilIdle()
        assertNull(viewModel.swap.value)
        val content = (viewModel.state.value as FuelUiState.Content).content
        assertEquals("Swap saved offline. It will sync when you're back online.", content.message)
        assertEquals(MealSlot.SNACK, repository.updateMealCalls.single().slot)
    }

    @Test
    fun swapErrorStaysInTheSheet() = runFuelTest {
        val repository = FakeFuelRepository().apply {
            updateMealResult = ApiResult.Error(ErrorCode.CONFLICT, "That meal changed on another device.")
        }
        val viewModel = FuelViewModel(repository, today = { testToday })
        viewModel.openSwap("2026-12-21", MealSlot.BREAKFAST)
        viewModel.selectSwapRecipe("recipe-toast")
        advanceUntilIdle()
        val content = viewModel.swap.value as SwapUiState.Content
        assertNull(content.submittingRecipeId)
        assertEquals("That meal changed on another device.", content.errorMessage)
    }

    @Test
    fun dismissingTheSwapSheetClosesIt() = runFuelTest {
        val repository = FakeFuelRepository()
        val viewModel = FuelViewModel(repository, today = { testToday })
        viewModel.openSwap("2026-12-21", MealSlot.BREAKFAST)
        assertNotNull(viewModel.swap.value)
        viewModel.dismissSwap()
        assertNull(viewModel.swap.value)
    }
}
