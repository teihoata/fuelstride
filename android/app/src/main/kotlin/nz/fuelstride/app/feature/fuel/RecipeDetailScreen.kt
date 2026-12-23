@file:Suppress("MatchingDeclarationName")

package nz.fuelstride.app.feature.fuel

import androidx.compose.foundation.layout.Arrangement
import androidx.compose.foundation.layout.Column
import androidx.compose.foundation.layout.Row
import androidx.compose.foundation.layout.WindowInsets
import androidx.compose.foundation.layout.fillMaxSize
import androidx.compose.foundation.layout.fillMaxWidth
import androidx.compose.foundation.layout.height
import androidx.compose.foundation.layout.navigationBars
import androidx.compose.foundation.layout.padding
import androidx.compose.foundation.layout.statusBars
import androidx.compose.foundation.layout.width
import androidx.compose.foundation.layout.windowInsetsPadding
import androidx.compose.foundation.rememberScrollState
import androidx.compose.foundation.verticalScroll
import androidx.compose.runtime.Composable
import androidx.compose.runtime.CompositionLocalProvider
import androidx.compose.ui.Alignment
import androidx.compose.ui.Modifier
import androidx.compose.ui.graphics.RectangleShape
import androidx.compose.ui.semantics.contentDescription
import androidx.compose.ui.semantics.heading
import androidx.compose.ui.semantics.semantics
import androidx.compose.ui.unit.dp
import nz.fuelstride.core.model.EnergyUnit
import nz.fuelstride.core.model.Recipe
import nz.fuelstride.design.Card
import nz.fuelstride.design.ChromeInsets
import nz.fuelstride.design.EmptyState
import nz.fuelstride.design.ErrorState
import nz.fuelstride.design.FuelstrideShapes
import nz.fuelstride.design.FuelstrideSymbols
import nz.fuelstride.design.GlassSurface
import nz.fuelstride.design.HeroNumber
import nz.fuelstride.design.HeroNumberStyle
import nz.fuelstride.design.IconButton
import nz.fuelstride.design.LocalChromeInsets
import nz.fuelstride.design.MacroBar
import nz.fuelstride.design.ReceiptList
import nz.fuelstride.design.ReceiptRow
import nz.fuelstride.design.RecipeCoverHero
import nz.fuelstride.design.Role
import nz.fuelstride.design.Skeleton
import nz.fuelstride.design.Stepper
import nz.fuelstride.design.SurfaceLevel
import nz.fuelstride.design.Text
import nz.fuelstride.design.TextRole
import nz.fuelstride.design.Toast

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
    if (state is RecipeDetailUiState.Content) {
        // The cover runs under the status bar, so this screen places its own vertical insets.
        CompositionLocalProvider(LocalChromeInsets provides ChromeInsets.None) {
            RecipeContentScreen(state, actions, modifier)
        }
        return
    }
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

                is RecipeDetailUiState.Content -> Unit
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
        Skeleton(
            modifier = Modifier.fillMaxWidth().height(240.dp),
            shape = FuelstrideShapes.heroCard,
            contentDescription = "Loading recipe"
        )
        Skeleton(modifier = Modifier.width(150.dp).height(16.dp))
        Skeleton(modifier = Modifier.fillMaxWidth().height(96.dp))
        Skeleton(modifier = Modifier.fillMaxWidth().height(200.dp))
    }
}

@Composable
private fun RecipeContentScreen(state: RecipeDetailUiState.Content, actions: RecipeDetailActions, modifier: Modifier) {
    FuelSurface(
        modifier = modifier,
        chrome = {
            GlassSurface(
                modifier = Modifier
                    .align(Alignment.TopStart)
                    .windowInsetsPadding(WindowInsets.statusBars)
                    .padding(12.dp),
                shape = FuelstrideShapes.scallop
            ) {
                IconButton(
                    symbol = FuelstrideSymbols.ArrowBack,
                    contentDescription = "Back",
                    onClick = actions.onBack
                )
            }
            if (state.isStale) {
                Toast(
                    message = "Showing saved data. It updates when you're back online.",
                    modifier = Modifier
                        .align(Alignment.BottomCenter)
                        .windowInsetsPadding(WindowInsets.navigationBars)
                        .padding(16.dp),
                    symbol = FuelstrideSymbols.CloudOff
                )
            }
        }
    ) {
        RecipeDetailContent(state, actions)
    }
}

@Composable
private fun RecipeDetailContent(state: RecipeDetailUiState.Content, actions: RecipeDetailActions) {
    val recipe = state.recipe
    Column(
        modifier = Modifier
            .fillMaxSize()
            .verticalScroll(rememberScrollState())
    ) {
        RecipeCoverHero(recipeId = recipe.id, aisles = coverAisles(recipe), title = recipe.title)
        Column(
            modifier = Modifier
                .fillMaxWidth()
                .windowInsetsPadding(WindowInsets.navigationBars)
                .padding(horizontal = 20.dp)
                .padding(top = 16.dp, bottom = if (state.isStale) 112.dp else 24.dp),
            verticalArrangement = Arrangement.spacedBy(12.dp)
        ) {
            Text(
                text = "${recipeTimeLabel(recipe.timeMin)} · Makes ${formatServings(recipe.servings.toDouble())}",
                modifier = Modifier.semantics {
                    contentDescription = "${recipeTimeSpoken(recipe.timeMin)} · " +
                        "Makes ${formatServings(recipe.servings.toDouble())}"
                },
                role = TextRole.TitleMedium
            )
            if (recipe.tags.isNotEmpty()) {
                Text(
                    text = recipe.tags.joinToString(" · ") { tag -> "#$tag" },
                    role = TextRole.LabelLarge,
                    colorRole = Role.Tertiary
                )
            }
            ServingsCard(state, actions)
            NutritionCard(state.recipe, state.energyUnit)
            IngredientsReceipt(recipe = recipe, servings = state.servings)
            Steps(recipe)
        }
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
                valueRange = 1..maxOf(20, recipeServings, state.servings)
            )
        }
    }
}

@Composable
private fun NutritionCard(recipe: Recipe, energyUnit: EnergyUnit) {
    val nutrition = recipe.perServing
    val energy = formatRecipeEnergy(nutrition.energyKJ, energyUnit)
    Card(tonalLevel = SurfaceLevel.Low) {
        HeroNumber(
            value = energy.filter { it.isDigit() }.toLong(),
            modifier = Modifier.semantics(mergeDescendants = true) { heading() },
            eyebrow = "Per serving",
            unit = energy.substringAfter(' '),
            style = HeroNumberStyle.HeroSmall,
            formatter = { "%,d".format(java.util.Locale.ROOT, it) }
        )
        MacroBar(
            proteinG = nutrition.proteinG.toFloat(),
            carbsG = nutrition.carbsG.toFloat(),
            fatG = nutrition.fatG.toFloat(),
            modifier = Modifier.padding(top = 12.dp),
            label = "Nutrition per serving"
        )
        Text(
            text = "Fibre ${formatGrams(nutrition.fibreG)}",
            modifier = Modifier.padding(top = 8.dp),
            role = TextRole.TitleSmall,
            tabularNumbers = true
        )
    }
}

@Composable
private fun IngredientsReceipt(recipe: Recipe, servings: Int) {
    ReceiptList(
        header = {
            Text(
                text = "Ingredients",
                modifier = Modifier.semantics { heading() },
                role = TextRole.TitleLarge
            )
            Text(
                text = "Quantities for ${formatServings(servings.toDouble())}",
                modifier = Modifier.padding(top = 2.dp, bottom = 8.dp),
                role = TextRole.BodySmall,
                colorRole = Role.OnSurfaceVariant
            )
        }
    ) {
        recipe.ingredients.forEach { ingredient ->
            val scaled = scaledIngredientQuantity(ingredient, recipe.servings, servings)
            ReceiptRow(
                name = ingredient.name,
                quantity = formatIngredientQuantity(scaled, ingredient.unit),
                tickable = false
            )
        }
    }
}

@Composable
private fun Steps(recipe: Recipe) {
    Text(
        text = "Steps",
        modifier = Modifier
            .padding(top = 12.dp)
            .semantics { heading() },
        role = TextRole.TitleLarge
    )
    recipe.steps.forEachIndexed { index, step ->
        Row(
            modifier = Modifier
                .fillMaxWidth()
                .semantics(mergeDescendants = true) {},
            horizontalArrangement = Arrangement.spacedBy(16.dp)
        ) {
            Text(
                text = "${index + 1}",
                role = TextRole.DisplayMedium,
                colorRole = Role.Tertiary,
                tabularNumbers = true
            )
            Text(
                text = step,
                modifier = Modifier
                    .weight(1f)
                    .padding(top = 8.dp),
                role = TextRole.TitleLarge
            )
        }
    }
}
