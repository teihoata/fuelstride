package nz.fuelstride.app.feature.fuel

import nz.fuelstride.core.model.EnergyUnit
import nz.fuelstride.core.model.ErrorCode
import nz.fuelstride.core.model.MeResponse
import nz.fuelstride.core.repository.LoadErrorKind
import nz.fuelstride.core.repository.Loadable
import org.junit.Assert.assertEquals
import org.junit.Assert.assertFalse
import org.junit.Assert.assertTrue
import org.junit.Test

class RecipeDetailViewModelTest {
    @Test
    fun showsLoading() = runFuelTest {
        val repository = FakeFuelRepository().apply {
            recipeValues["recipe-oats"] = Loadable.Loading
        }
        val viewModel = RecipeDetailViewModel(repository, "recipe-oats", initialServings = null)
        assertEquals(RecipeDetailUiState.Loading, viewModel.state.value)
    }

    @Test
    fun showsEmptyWhenTheRecipeIsMissing() = runFuelTest {
        val repository = FakeFuelRepository().apply {
            recipeValues["recipe-oats"] = Loadable.Empty
        }
        val viewModel = RecipeDetailViewModel(repository, "recipe-oats", initialServings = null)
        assertEquals(RecipeDetailUiState.Empty, viewModel.state.value)
    }

    @Test
    fun showsErrors() = runFuelTest {
        val api = FakeFuelRepository().apply {
            recipeValues["recipe-oats"] = Loadable.Error(LoadErrorKind.API, ErrorCode.NOT_FOUND, "Recipe not found")
        }
        assertEquals(
            RecipeDetailUiState.Error("Recipe not found"),
            RecipeDetailViewModel(api, "recipe-oats", null).state.value
        )
        val offline = FakeFuelRepository().apply {
            recipeValues["recipe-oats"] = Loadable.Error(LoadErrorKind.OFFLINE)
        }
        assertEquals(
            RecipeDetailUiState.Offline,
            RecipeDetailViewModel(offline, "recipe-oats", null).state.value
        )
    }

    @Test
    fun defaultsServingsToTheRecipeServings() = runFuelTest {
        val viewModel = RecipeDetailViewModel(FakeFuelRepository(), "recipe-oats", initialServings = null)
        val state = viewModel.state.value as RecipeDetailUiState.Content
        assertEquals(oatsRecipe, state.recipe)
        assertEquals(2, state.servings)
        assertEquals(EnergyUnit.KJ, state.energyUnit)
        assertFalse(state.isStale)
    }

    @Test
    fun usesTheServingsFromTheMealPlan() = runFuelTest {
        val viewModel = RecipeDetailViewModel(FakeFuelRepository(), "recipe-oats", initialServings = 3)
        val state = viewModel.state.value as RecipeDetailUiState.Content
        assertEquals(3, state.servings)
    }

    @Test
    fun changesServingsWithinBounds() = runFuelTest {
        val viewModel = RecipeDetailViewModel(FakeFuelRepository(), "recipe-oats", initialServings = 2)
        viewModel.changeServings(1)
        assertEquals(3, (viewModel.state.value as RecipeDetailUiState.Content).servings)
        viewModel.changeServings(-1)
        assertEquals(2, (viewModel.state.value as RecipeDetailUiState.Content).servings)
        viewModel.setServings(0)
        assertEquals(1, (viewModel.state.value as RecipeDetailUiState.Content).servings)
        viewModel.setServings(99)
        assertEquals(20, (viewModel.state.value as RecipeDetailUiState.Content).servings)
    }

    @Test
    fun usesTheProfilesEnergyUnitAndStaleFlag() = runFuelTest {
        val repository = FakeFuelRepository().apply {
            recipeValues["recipe-oats"] = Loadable.Content(oatsRecipe, isStale = true)
            profileValue = Loadable.Content(
                MeResponse(sampleUser, sampleProfile(EnergyUnit.KCAL)),
                isStale = false
            )
        }
        val viewModel = RecipeDetailViewModel(repository, "recipe-oats", null)
        val state = viewModel.state.value as RecipeDetailUiState.Content
        assertEquals(EnergyUnit.KCAL, state.energyUnit)
        assertTrue(state.isStale)
    }

    @Test
    fun retryLoadsTheRecipeAgain() = runFuelTest {
        val repository = FakeFuelRepository().apply {
            recipeValues["recipe-oats"] = Loadable.Error(LoadErrorKind.API, message = "Temporary problem")
        }
        val viewModel = RecipeDetailViewModel(repository, "recipe-oats", null)
        assertTrue(viewModel.state.value is RecipeDetailUiState.Error)
        repository.recipeValues["recipe-oats"] = Loadable.Content(oatsRecipe, isStale = false)
        viewModel.retry()
        assertTrue(viewModel.state.value is RecipeDetailUiState.Content)
        assertEquals(2, repository.recipeRequests.size)
    }
}
