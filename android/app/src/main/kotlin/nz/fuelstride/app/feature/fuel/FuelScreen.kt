@file:Suppress("TooManyFunctions")

package nz.fuelstride.app.feature.fuel

import androidx.compose.foundation.layout.Arrangement
import androidx.compose.foundation.layout.BoxScope
import androidx.compose.foundation.layout.Column
import androidx.compose.foundation.layout.ExperimentalLayoutApi
import androidx.compose.foundation.layout.FlowRow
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
import androidx.compose.runtime.DisposableEffect
import androidx.compose.runtime.getValue
import androidx.compose.runtime.mutableStateOf
import androidx.compose.runtime.remember
import androidx.compose.runtime.setValue
import androidx.compose.ui.Alignment
import androidx.compose.ui.Modifier
import androidx.compose.ui.platform.LocalContext
import androidx.compose.ui.semantics.heading
import androidx.compose.ui.semantics.semantics
import androidx.compose.ui.unit.dp
import androidx.lifecycle.Lifecycle
import androidx.lifecycle.LifecycleEventObserver
import androidx.lifecycle.compose.LocalLifecycleOwner
import androidx.lifecycle.compose.collectAsStateWithLifecycle
import androidx.lifecycle.viewmodel.compose.viewModel
import androidx.lifecycle.viewmodel.initializer
import androidx.lifecycle.viewmodel.viewModelFactory
import androidx.navigation.NavGraphBuilder
import androidx.navigation.NavHostController
import androidx.navigation.NavType
import androidx.navigation.compose.composable
import androidx.navigation.navArgument
import java.time.Clock
import java.time.LocalDate
import nz.fuelstride.app.FuelstrideApplication
import nz.fuelstride.app.navigation.TopLevelDestination
import nz.fuelstride.core.formatDate
import nz.fuelstride.core.model.EnergyUnit
import nz.fuelstride.core.model.MealSlot
import nz.fuelstride.core.model.NutritionTargets
import nz.fuelstride.core.model.Recipe
import nz.fuelstride.design.Banner
import nz.fuelstride.design.Button
import nz.fuelstride.design.ButtonStyle
import nz.fuelstride.design.Card
import nz.fuelstride.design.Chip
import nz.fuelstride.design.Divider
import nz.fuelstride.design.EmptyState
import nz.fuelstride.design.ErrorState
import nz.fuelstride.design.FuelstrideSymbols
import nz.fuelstride.design.IconButton
import nz.fuelstride.design.IconButtonVariant
import nz.fuelstride.design.ListGroup
import nz.fuelstride.design.ListRow
import nz.fuelstride.design.MacroBar
import nz.fuelstride.design.Role
import nz.fuelstride.design.Screen
import nz.fuelstride.design.Sheet
import nz.fuelstride.design.Skeleton
import nz.fuelstride.design.SurfaceLevel
import nz.fuelstride.design.Text
import nz.fuelstride.design.TextRole
import nz.fuelstride.design.WeekDay
import nz.fuelstride.design.WeekStrip
import nz.fuelstride.design.chromeInsets

/** The shared screen base for Fuel screens: opaque surface, glass backdrop and shell insets. */
@Composable
internal fun FuelSurface(modifier: Modifier = Modifier, content: @Composable BoxScope.() -> Unit) {
    Screen(modifier = modifier, content = content)
}

internal object FuelRoutes {
    const val RECIPE_PATTERN: String = "fuel/recipe/{recipeId}?servings={servings}"
    const val GENERATE: String = "fuel/generate"

    fun recipe(recipeId: String, servings: Double?): String {
        val query = servings?.let { "?servings=${Math.round(it)}" }.orEmpty()
        return "fuel/recipe/$recipeId$query"
    }
}

/** The back button and title shared by the Fuel detail screens. */
@Composable
internal fun FuelDetailHeader(title: String, onBack: () -> Unit) {
    Row(
        modifier = Modifier
            .fillMaxWidth()
            .padding(top = 8.dp),
        verticalAlignment = Alignment.CenterVertically,
        horizontalArrangement = Arrangement.spacedBy(8.dp)
    ) {
        IconButton(
            symbol = FuelstrideSymbols.ArrowBack,
            contentDescription = "Back",
            onClick = onBack,
            variant = IconButtonVariant.Standard
        )
        Text(
            text = title,
            modifier = Modifier.semantics { heading() },
            role = TextRole.TitleLarge
        )
    }
}

/** Navigation for the Fuel tab and its detail screens. */
fun NavGraphBuilder.fuelGraph(navController: NavHostController) {
    composable(TopLevelDestination.Fuel.route) { FuelTabRoute(navController) }
    composable(
        route = FuelRoutes.RECIPE_PATTERN,
        arguments = listOf(
            navArgument("recipeId") { type = NavType.StringType },
            navArgument("servings") {
                type = NavType.StringType
                nullable = true
                defaultValue = null
            }
        )
    ) { entry ->
        RecipeRoute(
            navController = navController,
            recipeId = entry.arguments?.getString("recipeId").orEmpty(),
            servings = entry.arguments?.getString("servings")?.toIntOrNull()
        )
    }
    composable(FuelRoutes.GENERATE) { GenerateRoute(navController) }
}

@Composable
private fun FuelTabRoute(navController: NavHostController) {
    val repository = rememberFuelRepository()
    val clock = rememberAppClock()
    val viewModel: FuelViewModel = viewModel(
        factory = viewModelFactory { initializer { FuelViewModel(repository, today = { LocalDate.now(clock) }) } }
    )
    val state by viewModel.state.collectAsStateWithLifecycle()
    val swap by viewModel.swap.collectAsStateWithLifecycle()
    RefreshOnReturn(viewModel)
    FuelScreen(
        state = state,
        swapState = swap,
        actions = FuelActions(
            onSelectDate = viewModel::selectDate,
            onOpenRecipe = { recipeId, servings ->
                navController.navigate(FuelRoutes.recipe(recipeId, servings))
            },
            onSwap = viewModel::openSwap,
            onSelectSwapRecipe = viewModel::selectSwapRecipe,
            onDismissSwap = viewModel::dismissSwap,
            onRetrySwap = viewModel::retrySwap,
            onAddToGroceryList = viewModel::addWeekToGroceryList,
            onGenerateWeek = { navController.navigate(FuelRoutes.GENERATE) },
            onRetry = viewModel::refresh,
            onRetryRecipe = viewModel::retryRecipe
        )
    )
}

@Composable
private fun RefreshOnReturn(viewModel: FuelViewModel) {
    var hasResumed by remember { mutableStateOf(false) }
    val lifecycleOwner = LocalLifecycleOwner.current
    DisposableEffect(lifecycleOwner) {
        val observer = LifecycleEventObserver { _, event ->
            if (event == Lifecycle.Event.ON_RESUME) {
                if (hasResumed) viewModel.refresh() else hasResumed = true
            }
        }
        lifecycleOwner.lifecycle.addObserver(observer)
        onDispose { lifecycleOwner.lifecycle.removeObserver(observer) }
    }
}

@Composable
private fun RecipeRoute(navController: NavHostController, recipeId: String, servings: Int?) {
    val repository = rememberFuelRepository()
    val viewModel: RecipeDetailViewModel = viewModel(
        factory = viewModelFactory {
            initializer { RecipeDetailViewModel(repository, recipeId, servings) }
        }
    )
    val state by viewModel.state.collectAsStateWithLifecycle()
    RecipeDetailScreen(
        state = state,
        actions = RecipeDetailActions(
            onBack = { navController.popBackStack() },
            onRetry = viewModel::retry,
            onServingsChange = viewModel::setServings
        )
    )
}

@Composable
private fun GenerateRoute(navController: NavHostController) {
    val repository = rememberFuelRepository()
    val clock = rememberAppClock()
    val viewModel: GenerateWeekViewModel = viewModel(
        factory = viewModelFactory {
            initializer { GenerateWeekViewModel(repository, today = { LocalDate.now(clock) }) }
        }
    )
    val state by viewModel.state.collectAsStateWithLifecycle()
    GenerateWeekScreen(
        state = state,
        actions = GenerateWeekActions(
            onBack = { navController.popBackStack() },
            onGenerate = viewModel::generate,
            onRetry = viewModel::retry,
            onAccept = viewModel::accept,
            onReject = viewModel::reject,
            onCancelGeneration = viewModel::cancelGeneration,
            onStartAgain = viewModel::startAgain,
            onDone = { navController.popBackStack() }
        )
    )
}

@Composable
internal fun rememberFuelRepository(): FuelRepository {
    val context = LocalContext.current
    return remember(context) {
        val application = context.applicationContext as FuelstrideApplication
        application.container.fuelRepository
    }
}

@Composable
private fun rememberAppClock(): Clock {
    val context = LocalContext.current
    return remember(context) {
        (context.applicationContext as FuelstrideApplication).container.clock
    }
}

internal data class FuelActions(
    val onSelectDate: (String) -> Unit = {},
    val onOpenRecipe: (String, Double) -> Unit = { _, _ -> },
    val onSwap: (String, MealSlot) -> Unit = { _, _ -> },
    val onSelectSwapRecipe: (String) -> Unit = {},
    val onDismissSwap: () -> Unit = {},
    val onRetrySwap: () -> Unit = {},
    val onAddToGroceryList: () -> Unit = {},
    val onGenerateWeek: () -> Unit = {},
    val onRetry: () -> Unit = {},
    val onRetryRecipe: () -> Unit = {}
)

@Composable
internal fun FuelScreen(
    state: FuelUiState,
    swapState: SwapUiState?,
    actions: FuelActions,
    modifier: Modifier = Modifier
) {
    val chrome = chromeInsets()
    FuelSurface(modifier = modifier) {
        when (state) {
            FuelUiState.Loading -> FuelLoading()

            FuelUiState.Empty -> EmptyState(
                title = "No meal plan yet",
                message = "Generate a week of meals to see your daily targets and recipes.",
                symbol = FuelstrideSymbols.RestaurantMenu,
                actionLabel = "Generate week",
                onAction = actions.onGenerateWeek,
                modifier = Modifier.padding(top = chrome.top, bottom = chrome.bottom)
            )

            is FuelUiState.Error -> ErrorState(
                title = "Could not load your meals",
                message = state.message,
                modifier = Modifier
                    .align(Alignment.Center)
                    .padding(top = chrome.top, bottom = chrome.bottom),
                onRetry = actions.onRetry
            )

            FuelUiState.Offline -> ErrorState(
                title = "You're offline",
                message = "Connect to the internet to load your meal plan and targets.",
                modifier = Modifier
                    .align(Alignment.Center)
                    .padding(top = chrome.top, bottom = chrome.bottom),
                onRetry = actions.onRetry
            )

            is FuelUiState.Content -> FuelContentList(state, actions)
        }
        SwapMealSheet(state = swapState, actions = actions)
    }
}

@Composable
private fun FuelLoading() {
    val chrome = chromeInsets()
    Column(
        modifier = Modifier
            .fillMaxSize()
            .padding(top = chrome.top, bottom = chrome.bottom)
            .padding(16.dp)
            .semantics { heading() },
        verticalArrangement = Arrangement.spacedBy(12.dp)
    ) {
        Skeleton(modifier = Modifier.width(140.dp), contentDescription = "Loading date")
        Column(verticalArrangement = Arrangement.spacedBy(8.dp)) {
            repeat(7) { Skeleton(modifier = Modifier.height(48.dp)) }
        }
        Skeleton(modifier = Modifier.fillMaxWidth().height(160.dp), contentDescription = "Loading targets")
        repeat(2) {
            Skeleton(modifier = Modifier.fillMaxWidth().height(120.dp), contentDescription = "Loading meals")
        }
    }
}

@Composable
private fun FuelContentList(state: FuelUiState.Content, actions: FuelActions) {
    val chrome = chromeInsets()
    val content = state.content
    val selectedIndex = content.days.indexOfFirst { it.date == content.selectedDate }.coerceAtLeast(0)
    Column(
        modifier = Modifier
            .fillMaxSize()
            .verticalScroll(rememberScrollState())
            .padding(horizontal = 16.dp)
            .padding(top = chrome.top + 16.dp, bottom = chrome.bottom + 16.dp),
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
        WeekStrip(
            days = content.days.map { day ->
                WeekDay(dayLabel = day.dayLabel, dateLabel = day.dateLabel, hasWorkout = day.hasMeals)
            },
            selectedIndex = selectedIndex,
            onSelect = { index -> actions.onSelectDate(content.days[index].date) },
            label = "Meal plan days"
        )
        Text(
            text = "${dayTitle(content.selectedDate)} ${formatDate(content.selectedDate)}",
            modifier = Modifier.semantics { heading() },
            role = TextRole.TitleLarge
        )
        TargetsCard(content)
        MealsSection(content, actions)
        FuelMessageAndActions(content, actions)
        Spacer(modifier = Modifier.height(8.dp))
    }
}

@Composable
private fun MealsSection(content: FuelContent, actions: FuelActions) {
    Text(
        text = "Meals",
        modifier = Modifier.semantics { heading() },
        role = TextRole.TitleMedium
    )
    if (content.meals.isEmpty()) {
        Card(tonalLevel = SurfaceLevel.Low) {
            Text(
                text = "No meals planned for this day.",
                role = TextRole.BodyMedium,
                colorRole = Role.OnSurfaceVariant
            )
        }
    } else {
        content.meals.forEach { meal ->
            MealCardItem(meal = meal, date = content.selectedDate, content = content, actions = actions)
        }
    }
}

@Composable
private fun FuelMessageAndActions(content: FuelContent, actions: FuelActions) {
    content.message?.let { message ->
        Banner(
            title = message,
            message = (content.groceryAction as? GroceryAction.Success)?.let { action -> "List: ${action.listTitle}" },
            symbol = if (content.messageIsError) FuelstrideSymbols.Warning else FuelstrideSymbols.CheckCircle,
            role = if (content.messageIsError) Role.ErrorContainer else Role.PrimaryContainer
        )
    }
    val action = content.groceryAction
    Button(
        text = when (action) {
            is GroceryAction.Submitting -> "Adding to grocery list…"
            is GroceryAction.Success, GroceryAction.SavedOffline -> "Added to grocery list"
            GroceryAction.Idle -> "Add week to grocery list"
        },
        onClick = actions.onAddToGroceryList,
        modifier = Modifier.fillMaxWidth(),
        symbol = FuelstrideSymbols.ShoppingCart,
        enabled = action !is GroceryAction.Submitting &&
            action !is GroceryAction.Success &&
            action !is GroceryAction.SavedOffline
    )
    Button(
        text = "Generate a new week",
        onClick = actions.onGenerateWeek,
        modifier = Modifier.fillMaxWidth(),
        style = ButtonStyle.Outlined
    )
}

@Composable
private fun TargetsCard(content: FuelContent) {
    Card(tonalLevel = SurfaceLevel.Container) {
        Row(
            modifier = Modifier.fillMaxWidth(),
            verticalAlignment = Alignment.CenterVertically,
            horizontalArrangement = Arrangement.SpaceBetween
        ) {
            Text(
                text = "Targets",
                modifier = Modifier.semantics { heading() },
                role = TextRole.TitleLarge
            )
            if (content.targets != null) {
                val dayType = content.targets.dayType
                Chip(label = dayTypeLabel(dayType), onClick = {}, selected = null)
            }
        }
        content.targets?.let { targets ->
            Text(
                text = dayTypeExplanation(targets.dayType),
                modifier = Modifier.padding(top = 4.dp),
                role = TextRole.BodySmall,
                colorRole = Role.OnSurfaceVariant
            )
            TargetsMetrics(targets = targets, energyUnit = content.energyUnit)
        } ?: Text(
            text = "Daily targets for this day aren't available yet.",
            modifier = Modifier.padding(top = 8.dp),
            role = TextRole.BodyMedium,
            colorRole = Role.OnSurfaceVariant
        )
    }
}

@Composable
private fun TargetsMetrics(targets: NutritionTargets, energyUnit: EnergyUnit) {
    MacroBar(
        proteinG = targets.proteinG.toFloat(),
        carbsG = targets.carbsG.toFloat(),
        fatG = targets.fatG.toFloat(),
        modifier = Modifier.padding(top = 12.dp),
        label = "Today's macro targets"
    )
    Column(modifier = Modifier.padding(top = 12.dp)) {
        TargetRow("Energy", formatRecipeEnergy(targets.energyKJ, energyUnit))
        TargetRow("Protein", formatGrams(targets.proteinG))
        TargetRow("Carbohydrate", formatGrams(targets.carbsG))
        TargetRow("Fat", formatGrams(targets.fatG))
        TargetRow("Fibre", formatGrams(targets.fibreG))
        TargetRow("Fluid", formatMillilitres(targets.fluidMl))
    }
}

@Composable
private fun TargetRow(label: String, value: String) {
    Row(
        modifier = Modifier
            .fillMaxWidth()
            .padding(vertical = 4.dp),
        verticalAlignment = Alignment.CenterVertically,
        horizontalArrangement = Arrangement.SpaceBetween
    ) {
        Text(text = label, role = TextRole.BodyMedium, colorRole = Role.OnSurfaceVariant)
        Text(text = value, role = TextRole.BodyMedium, tabularNumbers = true)
    }
}

@OptIn(ExperimentalLayoutApi::class)
@Composable
private fun MealCardItem(meal: MealCard, date: String, content: FuelContent, actions: FuelActions) {
    Card(tonalLevel = SurfaceLevel.Low) {
        Text(text = meal.slotLabel, role = TextRole.LabelMedium, colorRole = Role.Primary)
        MealSummary(meal = meal, content = content, onRetry = actions.onRetryRecipe)
        FlowRow(
            modifier = Modifier.padding(top = 8.dp),
            horizontalArrangement = Arrangement.spacedBy(8.dp)
        ) {
            Button(
                text = "View recipe",
                onClick = { actions.onOpenRecipe(meal.recipeId, meal.servings) },
                style = ButtonStyle.Text,
                enabled = meal.recipe is MealRecipe.Ready
            )
            Button(
                text = "Swap",
                onClick = { actions.onSwap(date, meal.slot) },
                style = ButtonStyle.Outlined
            )
        }
    }
}

@Composable
private fun MealSummary(meal: MealCard, content: FuelContent, onRetry: () -> Unit) {
    when (val recipeState = meal.recipe) {
        MealRecipe.Loading -> {
            Skeleton(
                modifier = Modifier
                    .padding(top = 4.dp)
                    .width(180.dp)
                    .height(22.dp),
                contentDescription = "Loading recipe"
            )
            Skeleton(
                modifier = Modifier
                    .padding(top = 6.dp)
                    .width(120.dp)
                    .height(14.dp)
            )
        }

        MealRecipe.Offline -> MealProblem(
            message = "Recipe details aren't available offline.",
            onRetry = onRetry
        )

        is MealRecipe.Unavailable -> MealProblem(message = recipeState.message, onRetry = onRetry)

        is MealRecipe.Ready -> {
            val recipe = recipeState.recipe
            Text(
                text = recipe.title,
                modifier = Modifier.padding(top = 2.dp),
                role = TextRole.TitleMedium
            )
            Text(
                text = "${formatQuantity(recipe.timeMin)} min · ${formatServings(meal.servings)} · " +
                    "${formatRecipeEnergy(recipe.perServing.energyKJ, content.energyUnit)} per serving",
                modifier = Modifier.padding(top = 2.dp),
                role = TextRole.BodySmall,
                colorRole = Role.OnSurfaceVariant
            )
        }
    }
}

@Composable
private fun MealProblem(message: String, onRetry: () -> Unit) {
    Text(
        text = message,
        modifier = Modifier.padding(top = 4.dp),
        role = TextRole.BodyMedium,
        colorRole = Role.OnSurfaceVariant
    )
    Button(
        text = "Retry",
        onClick = onRetry,
        style = ButtonStyle.Text,
        symbol = FuelstrideSymbols.Refresh
    )
}

@Composable
private fun SwapMealSheet(state: SwapUiState?, actions: FuelActions) {
    if (state == null) return
    Sheet(
        visible = true,
        onDismissRequest = actions.onDismissSwap,
        title = "Swap ${state.slotLabel.lowercase()}"
    ) {
        when (state) {
            is SwapUiState.Loading -> Column(verticalArrangement = Arrangement.spacedBy(8.dp)) {
                repeat(3) {
                    Skeleton(
                        modifier = Modifier.fillMaxWidth().height(56.dp),
                        contentDescription = "Loading recipes"
                    )
                }
            }

            is SwapUiState.Empty -> Text(
                text = "No recipes to choose from yet.",
                role = TextRole.BodyMedium,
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
        verticalArrangement = Arrangement.spacedBy(8.dp)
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
        ListGroup(tonalLevel = SurfaceLevel.Container) {
            state.recipes.forEachIndexed { index, recipe ->
                SwapRecipeRow(
                    recipe = recipe,
                    energyUnit = state.energyUnit,
                    submitting = state.submittingRecipeId == recipe.id,
                    enabled = state.submittingRecipeId == null,
                    onClick = { actions.onSelectSwapRecipe(recipe.id) }
                )
                if (index < state.recipes.lastIndex) Divider()
            }
        }
    }
}

@Composable
private fun SwapRecipeRow(
    recipe: Recipe,
    energyUnit: EnergyUnit,
    submitting: Boolean,
    enabled: Boolean,
    onClick: () -> Unit
) {
    ListRow(
        headline = recipe.title,
        supportingText = "${formatQuantity(recipe.timeMin)} min · " +
            "${formatRecipeEnergy(recipe.perServing.energyKJ, energyUnit)} per serving",
        trailingText = if (submitting) "Swapping…" else null,
        trailingSymbol = if (submitting) null else FuelstrideSymbols.ChevronRight,
        trailingDescription = if (submitting) null else "Swap to ${recipe.title}",
        onClick = onClick,
        enabled = enabled
    )
}
