package nz.fuelstride.app.feature.fuel

import androidx.compose.foundation.clickable
import androidx.compose.foundation.layout.Arrangement
import androidx.compose.foundation.layout.Column
import androidx.compose.foundation.layout.Row
import androidx.compose.foundation.layout.fillMaxWidth
import androidx.compose.foundation.layout.height
import androidx.compose.foundation.layout.padding
import androidx.compose.foundation.layout.size
import androidx.compose.foundation.rememberScrollState
import androidx.compose.foundation.verticalScroll
import androidx.compose.runtime.Composable
import androidx.compose.ui.Alignment
import androidx.compose.ui.Modifier
import androidx.compose.ui.semantics.Role as SemanticsRole
import androidx.compose.ui.semantics.contentDescription
import androidx.compose.ui.semantics.semantics
import androidx.compose.ui.unit.dp
import nz.fuelstride.core.model.EnergyUnit
import nz.fuelstride.core.model.Recipe
import nz.fuelstride.design.Banner
import nz.fuelstride.design.ErrorState
import nz.fuelstride.design.FuelstrideSymbols
import nz.fuelstride.design.Icon
import nz.fuelstride.design.RecipeCover
import nz.fuelstride.design.Role
import nz.fuelstride.design.Sheet
import nz.fuelstride.design.Skeleton
import nz.fuelstride.design.Surface
import nz.fuelstride.design.SurfaceLevel
import nz.fuelstride.design.Text
import nz.fuelstride.design.TextRole
import nz.fuelstride.design.pressSquash

/** The sheet that swaps one meal for another recipe. */
@Composable
internal fun SwapMealSheet(state: SwapUiState?, actions: FuelActions) {
    if (state == null) return
    Sheet(
        visible = true,
        onDismissRequest = actions.onDismissSwap,
        title = "Swap ${state.slotLabel.lowercase()}"
    ) {
        when (state) {
            is SwapUiState.Loading -> Column(verticalArrangement = Arrangement.spacedBy(12.dp)) {
                repeat(3) {
                    Skeleton(
                        modifier = Modifier.fillMaxWidth().height(COVER_SIZE),
                        contentDescription = "Loading recipes"
                    )
                }
            }

            is SwapUiState.Empty -> Text(
                text = "No recipes to choose from yet.",
                role = TextRole.BodyLarge,
                colorRole = Role.OnSurfaceVariant
            )

            is SwapUiState.Error -> ErrorState(
                title = "Could not load recipes",
                message = state.message,
                onRetry = actions.onRetrySwap
            )

            is SwapUiState.Offline -> ErrorState(
                title = "You're offline",
                message = "Connect to the internet to choose a recipe.",
                onRetry = actions.onRetrySwap
            )

            is SwapUiState.Content -> SwapSheetContent(state, actions)
        }
    }
}

@Composable
private fun SwapSheetContent(state: SwapUiState.Content, actions: FuelActions) {
    Column(
        modifier = Modifier.verticalScroll(rememberScrollState()),
        verticalArrangement = Arrangement.spacedBy(12.dp)
    ) {
        if (state.isStale) {
            Text(
                text = "Showing saved recipes.",
                role = TextRole.BodySmall,
                colorRole = Role.OnSurfaceVariant
            )
        }
        state.errorMessage?.let { message ->
            Banner(
                title = "Could not swap this meal",
                message = message,
                symbol = FuelstrideSymbols.Warning,
                role = Role.ErrorContainer
            )
        }
        state.recipes.forEach { recipe ->
            SwapRecipeCard(
                recipe = recipe,
                energyUnit = state.energyUnit,
                submitting = state.submittingRecipeId == recipe.id,
                enabled = state.submittingRecipeId == null,
                onClick = { actions.onSelectSwapRecipe(recipe.id) }
            )
        }
    }
}

@Composable
private fun SwapRecipeCard(
    recipe: Recipe,
    energyUnit: EnergyUnit,
    submitting: Boolean,
    enabled: Boolean,
    onClick: () -> Unit
) {
    Surface(tonalLevel = SurfaceLevel.Container, modifier = Modifier.fillMaxWidth()) {
        Row(
            modifier = Modifier
                .pressSquash(enabled = enabled)
                .clickable(
                    enabled = enabled,
                    role = SemanticsRole.Button,
                    onClickLabel = "Swap to ${recipe.title}",
                    onClick = onClick
                ),
            verticalAlignment = Alignment.CenterVertically,
            horizontalArrangement = Arrangement.spacedBy(12.dp)
        ) {
            RecipeCover(
                recipeId = recipe.id,
                aisles = coverAisles(recipe),
                modifier = Modifier.size(COVER_SIZE)
            )
            Column(modifier = Modifier.weight(1f).padding(vertical = 8.dp)) {
                Text(text = recipe.title, role = TextRole.TitleMedium)
                Text(
                    text = formatRecipeEnergy(recipe.perServing.energyKJ, energyUnit),
                    role = TextRole.TitleLarge,
                    tabularNumbers = true
                )
                Text(
                    text = if (submitting) "Swapping…" else "${recipeTimeLabel(recipe.timeMin)} · per serving",
                    modifier = if (submitting) {
                        Modifier
                    } else {
                        Modifier.semantics {
                            contentDescription = "${recipeTimeSpoken(recipe.timeMin)} · per serving"
                        }
                    },
                    role = TextRole.BodySmall,
                    colorRole = Role.OnSurfaceVariant
                )
            }
            if (!submitting) {
                Icon(
                    symbol = FuelstrideSymbols.ChevronRight,
                    contentDescription = null,
                    modifier = Modifier.padding(end = 12.dp)
                )
            }
        }
    }
}

private val COVER_SIZE = 96.dp
