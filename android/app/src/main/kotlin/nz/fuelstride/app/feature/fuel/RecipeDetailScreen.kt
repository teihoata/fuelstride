@file:Suppress("MatchingDeclarationName")

package nz.fuelstride.app.feature.fuel

import androidx.compose.foundation.layout.Arrangement
import androidx.compose.foundation.layout.Column
import androidx.compose.foundation.layout.Row
import androidx.compose.foundation.layout.Spacer
import androidx.compose.foundation.layout.fillMaxSize
import androidx.compose.foundation.layout.fillMaxWidth
import androidx.compose.foundation.layout.height
import androidx.compose.foundation.layout.padding
import androidx.compose.foundation.layout.width
import androidx.compose.foundation.rememberScrollState
import androidx.compose.foundation.verticalScroll
import androidx.compose.runtime.Composable
import androidx.compose.ui.Alignment
import androidx.compose.ui.Modifier
import androidx.compose.ui.semantics.heading
import androidx.compose.ui.semantics.semantics
import androidx.compose.ui.unit.dp
import nz.fuelstride.core.model.Recipe
import nz.fuelstride.design.Banner
import nz.fuelstride.design.Card
import nz.fuelstride.design.Divider
import nz.fuelstride.design.EmptyState
import nz.fuelstride.design.ErrorState
import nz.fuelstride.design.FuelstrideSymbols
import nz.fuelstride.design.MacroBar
import nz.fuelstride.design.Role
import nz.fuelstride.design.Skeleton
import nz.fuelstride.design.Stepper
import nz.fuelstride.design.SurfaceLevel
import nz.fuelstride.design.Text
import nz.fuelstride.design.TextRole

internal data class RecipeDetailActions(
    val onBack: () -> Unit = {},
    val onRetry: () -> Unit = {},
    val onServingsChange: (Int) -> Unit = {}
)

@Composable
internal fun RecipeDetailScreen(
    state: RecipeDetailUiState,
    actions: RecipeDetailActions,
    modifier: Modifier = Modifier
) {
    FuelSurface(modifier = modifier) {
        Column(
            modifier = Modifier
                .fillMaxSize()
                .padding(horizontal = 16.dp)
        ) {
            FuelDetailHeader(title = "Recipe", onBack = actions.onBack)
            when (state) {
                RecipeDetailUiState.Loading -> RecipeDetailLoading()

                RecipeDetailUiState.Empty -> EmptyState(
                    title = "Recipe not found",
                    message = "This recipe isn't available.",
                    symbol = FuelstrideSymbols.RestaurantMenu,
                    actionLabel = "Back to Fuel",
                    onAction = actions.onBack
                )

                is RecipeDetailUiState.Error -> ErrorState(
                    title = "Could not load this recipe",
                    message = state.message,
                    modifier = Modifier.padding(top = 24.dp),
                    onRetry = actions.onRetry
                )

                RecipeDetailUiState.Offline -> ErrorState(
                    title = "You're offline",
                    message = "Connect to the internet to load this recipe.",
                    modifier = Modifier.padding(top = 24.dp),
                    onRetry = actions.onRetry
                )

                is RecipeDetailUiState.Content -> RecipeDetailContent(state, actions)
            }
        }
    }
}

@Composable
private fun RecipeDetailLoading() {
    Column(
        modifier = Modifier.padding(top = 16.dp),
        verticalArrangement = Arrangement.spacedBy(12.dp)
    ) {
        Skeleton(modifier = Modifier.width(220.dp).height(28.dp), contentDescription = "Loading recipe")
        Skeleton(modifier = Modifier.width(150.dp).height(16.dp))
        Skeleton(modifier = Modifier.fillMaxWidth().height(96.dp))
        Skeleton(modifier = Modifier.fillMaxWidth().height(160.dp))
        Skeleton(modifier = Modifier.fillMaxWidth().height(140.dp))
    }
}

@Composable
private fun RecipeDetailContent(state: RecipeDetailUiState.Content, actions: RecipeDetailActions) {
    val recipe = state.recipe
    Column(
        modifier = Modifier
            .fillMaxSize()
            .verticalScroll(rememberScrollState())
            .padding(top = 8.dp),
        verticalArrangement = Arrangement.spacedBy(12.dp)
    ) {
        if (state.isStale) {
            Banner(
                title = "Showing saved data",
                message = "This updates when you're back online.",
                symbol = FuelstrideSymbols.CloudOff,
                role = Role.SurfaceContainerHigh
            )
        }
        Text(
            text = recipe.title,
            modifier = Modifier.semantics { heading() },
            role = TextRole.HeadlineSmall
        )
        if (recipe.tags.isNotEmpty()) {
            Text(
                text = recipe.tags.joinToString(" · ") { tag -> "#$tag" },
                role = TextRole.BodySmall,
                colorRole = Role.Primary
            )
        }
        Text(
            text = "${formatQuantity(recipe.timeMin)} min · Makes ${formatServings(recipe.servings.toDouble())}",
            role = TextRole.BodyMedium,
            colorRole = Role.OnSurfaceVariant
        )
        ServingsCard(state, actions)
        NutritionCard(state)
        IngredientsCard(recipe = recipe, servings = state.servings)
        StepsCard(recipe)
        Spacer(modifier = Modifier.height(16.dp))
    }
}

@Composable
private fun ServingsCard(state: RecipeDetailUiState.Content, actions: RecipeDetailActions) {
    val recipeServings = state.recipe.servings
    Card(tonalLevel = SurfaceLevel.Container) {
        Row(
            modifier = Modifier.fillMaxWidth(),
            verticalAlignment = Alignment.CenterVertically,
            horizontalArrangement = Arrangement.SpaceBetween
        ) {
            Column(modifier = Modifier.weight(1f)) {
                Text(text = "Servings", role = TextRole.TitleMedium)
                Text(
                    text = "Ingredients scaled for ${formatServings(state.servings.toDouble())}",
                    role = TextRole.BodySmall,
                    colorRole = Role.OnSurfaceVariant
                )
            }
            Stepper(
                value = state.servings,
                onValueChange = actions.onServingsChange,
                label = "Servings",
                valueRange = 1..maxOf(20, recipeServings)
            )
        }
    }
}

@Composable
private fun NutritionCard(state: RecipeDetailUiState.Content) {
    val nutrition = state.recipe.perServing
    Card(tonalLevel = SurfaceLevel.Low) {
        Text(text = "Nutrition per serving", role = TextRole.TitleMedium)
        Text(
            text = formatRecipeEnergy(nutrition.energyKJ, state.energyUnit),
            modifier = Modifier
                .padding(top = 4.dp)
                .semantics { heading() },
            role = TextRole.HeadlineSmall,
            tabularNumbers = true
        )
        MacroBar(
            proteinG = nutrition.proteinG.toFloat(),
            carbsG = nutrition.carbsG.toFloat(),
            fatG = nutrition.fatG.toFloat(),
            modifier = Modifier.padding(top = 12.dp),
            label = "Nutrition per serving"
        )
        Row(
            modifier = Modifier
                .fillMaxWidth()
                .padding(top = 8.dp),
            horizontalArrangement = Arrangement.SpaceBetween
        ) {
            Text(text = "Fibre", role = TextRole.BodyMedium, colorRole = Role.OnSurfaceVariant)
            Text(text = formatGrams(nutrition.fibreG), role = TextRole.BodyMedium, tabularNumbers = true)
        }
    }
}

@Composable
private fun IngredientsCard(recipe: Recipe, servings: Int) {
    Card(tonalLevel = SurfaceLevel.Low) {
        Text(text = "Ingredients", role = TextRole.TitleMedium)
        Text(
            text = "Quantities for ${formatServings(servings.toDouble())}",
            modifier = Modifier.padding(top = 2.dp, bottom = 4.dp),
            role = TextRole.BodySmall,
            colorRole = Role.OnSurfaceVariant
        )
        recipe.ingredients.forEachIndexed { index, ingredient ->
            val scaled = scaledIngredientQuantity(ingredient, recipe.servings, servings)
            Row(
                modifier = Modifier
                    .fillMaxWidth()
                    .padding(vertical = 8.dp),
                verticalAlignment = Alignment.CenterVertically,
                horizontalArrangement = Arrangement.spacedBy(12.dp)
            ) {
                Text(
                    text = ingredient.name,
                    modifier = Modifier.weight(1f),
                    role = TextRole.BodyMedium
                )
                Text(
                    text = formatIngredientQuantity(scaled, ingredient.unit),
                    role = TextRole.BodyMedium,
                    colorRole = Role.OnSurfaceVariant,
                    tabularNumbers = true
                )
            }
            if (index < recipe.ingredients.lastIndex) Divider()
        }
    }
}

@Composable
private fun StepsCard(recipe: Recipe) {
    Card(tonalLevel = SurfaceLevel.Low) {
        Text(text = "Steps", role = TextRole.TitleMedium)
        recipe.steps.forEachIndexed { index, step ->
            Row(
                modifier = Modifier
                    .fillMaxWidth()
                    .padding(top = 8.dp),
                horizontalArrangement = Arrangement.spacedBy(8.dp)
            ) {
                Text(
                    text = "${index + 1}.",
                    role = TextRole.LabelLarge,
                    colorRole = Role.Primary,
                    tabularNumbers = true
                )
                Text(text = step, modifier = Modifier.weight(1f), role = TextRole.BodyMedium)
            }
        }
    }
}
