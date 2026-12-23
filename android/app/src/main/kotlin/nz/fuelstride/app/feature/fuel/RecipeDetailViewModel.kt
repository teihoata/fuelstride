package nz.fuelstride.app.feature.fuel

import androidx.lifecycle.ViewModel
import androidx.lifecycle.viewModelScope
import kotlinx.coroutines.ExperimentalCoroutinesApi
import kotlinx.coroutines.flow.MutableStateFlow
import kotlinx.coroutines.flow.SharingStarted
import kotlinx.coroutines.flow.StateFlow
import kotlinx.coroutines.flow.combine
import kotlinx.coroutines.flow.flatMapLatest
import kotlinx.coroutines.flow.stateIn
import kotlinx.coroutines.flow.update
import nz.fuelstride.core.model.EnergyUnit
import nz.fuelstride.core.model.MeResponse
import nz.fuelstride.core.model.Recipe
import nz.fuelstride.core.repository.LoadErrorKind
import nz.fuelstride.core.repository.Loadable

private const val DEFAULT_RECIPE_ERROR = "Could not load this recipe. Try again."
private const val DEFAULT_MAX_SERVINGS = 20

internal sealed interface RecipeDetailUiState {
    data object Loading : RecipeDetailUiState
    data object Empty : RecipeDetailUiState
    data class Error(val message: String) : RecipeDetailUiState
    data object Offline : RecipeDetailUiState
    data class Content(val recipe: Recipe, val servings: Int, val energyUnit: EnergyUnit, val isStale: Boolean) :
        RecipeDetailUiState
}

@OptIn(ExperimentalCoroutinesApi::class)
internal class RecipeDetailViewModel(
    private val repository: FuelRepository,
    private val recipeId: String,
    initialServings: Int?,
    private val maxServings: Int = DEFAULT_MAX_SERVINGS
) : ViewModel() {
    private val largestServings = maxOf(maxServings, initialServings ?: 0)
    private val chosenServings = MutableStateFlow(initialServings?.coerceAtLeast(1))
    private val reload = MutableStateFlow(0)

    val state: StateFlow<RecipeDetailUiState> = combine(
        reload.flatMapLatest { repository.recipe(recipeId) },
        repository.profile(),
        chosenServings
    ) { recipeLoad, profileLoad, chosen ->
        stateFor(recipeLoad, profileLoad, chosen)
    }.stateIn(viewModelScope, SharingStarted.Eagerly, RecipeDetailUiState.Loading)

    fun retry() {
        reload.update { it + 1 }
    }

    fun setServings(value: Int) {
        val recipeServings = (state.value as? RecipeDetailUiState.Content)?.recipe?.servings ?: 1
        chosenServings.value = value.coerceIn(1, maxOf(largestServings, recipeServings))
    }

    fun changeServings(delta: Int) {
        val current = (state.value as? RecipeDetailUiState.Content)?.servings ?: return
        setServings(current + delta)
    }

    private fun stateFor(
        recipeLoad: Loadable<Recipe>,
        profileLoad: Loadable<MeResponse>,
        chosen: Int?
    ): RecipeDetailUiState = when (recipeLoad) {
        Loadable.Loading -> RecipeDetailUiState.Loading

        Loadable.Empty -> RecipeDetailUiState.Empty

        is Loadable.Error -> if (recipeLoad.kind == LoadErrorKind.OFFLINE) {
            RecipeDetailUiState.Offline
        } else {
            RecipeDetailUiState.Error(recipeLoad.message ?: DEFAULT_RECIPE_ERROR)
        }

        is Loadable.Content -> {
            val recipe = recipeLoad.data
            val servings = (chosen ?: recipe.servings).coerceIn(1, maxOf(largestServings, recipe.servings))
            val unit = (profileLoad as? Loadable.Content)?.data?.profile?.energyUnit ?: EnergyUnit.KJ
            RecipeDetailUiState.Content(
                recipe = recipe,
                servings = servings,
                energyUnit = unit,
                isStale = recipeLoad.isStale
            )
        }
    }
}
