@file:Suppress("TooManyFunctions", "MagicNumber")

package nz.fuelstride.app.feature.fuel

import androidx.compose.foundation.layout.Arrangement
import androidx.compose.foundation.layout.BoxScope
import androidx.compose.foundation.layout.BoxWithConstraints
import androidx.compose.foundation.layout.Column
import androidx.compose.foundation.layout.ExperimentalLayoutApi
import androidx.compose.foundation.layout.FlowRow
import androidx.compose.foundation.layout.IntrinsicSize
import androidx.compose.foundation.layout.Row
import androidx.compose.foundation.layout.fillMaxHeight
import androidx.compose.foundation.layout.fillMaxSize
import androidx.compose.foundation.layout.fillMaxWidth
import androidx.compose.foundation.layout.height
import androidx.compose.foundation.layout.padding
import androidx.compose.foundation.layout.width
import androidx.compose.foundation.rememberScrollState
import androidx.compose.foundation.shape.CircleShape
import androidx.compose.foundation.verticalScroll
import androidx.compose.runtime.Composable
import androidx.compose.runtime.CompositionLocalProvider
import androidx.compose.runtime.DisposableEffect
import androidx.compose.runtime.getValue
import androidx.compose.runtime.mutableIntStateOf
import androidx.compose.runtime.mutableStateOf
import androidx.compose.runtime.remember
import androidx.compose.runtime.setValue
import androidx.compose.ui.Alignment
import androidx.compose.ui.Modifier
import androidx.compose.ui.graphics.RectangleShape
import androidx.compose.ui.graphics.vector.ImageVector
import androidx.compose.ui.layout.onSizeChanged
import androidx.compose.ui.platform.LocalContext
import androidx.compose.ui.platform.LocalDensity
import androidx.compose.ui.platform.testTag
import androidx.compose.ui.semantics.LiveRegionMode
import androidx.compose.ui.semantics.clearAndSetSemantics
import androidx.compose.ui.semantics.contentDescription
import androidx.compose.ui.semantics.heading
import androidx.compose.ui.semantics.isTraversalGroup
import androidx.compose.ui.semantics.liveRegion
import androidx.compose.ui.semantics.semantics
import androidx.compose.ui.semantics.traversalIndex
import androidx.compose.ui.unit.Dp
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
import nz.fuelstride.app.feature.goal.OnGoalSaved
import nz.fuelstride.app.feature.settings.SettingsRoutes
import nz.fuelstride.app.navigation.HeroUnderTopBar
import nz.fuelstride.app.navigation.TopLevelDestination
import nz.fuelstride.app.navigation.heroTopInset
import nz.fuelstride.core.formatDate
import nz.fuelstride.core.formatFluid
import nz.fuelstride.core.model.EnergyUnit
import nz.fuelstride.core.model.MealSlot
import nz.fuelstride.core.model.NutritionTargets
import nz.fuelstride.core.model.Recipe
import nz.fuelstride.design.Button
import nz.fuelstride.design.ButtonStyle
import nz.fuelstride.design.Card
import nz.fuelstride.design.EmptyState
import nz.fuelstride.design.Energy
import nz.fuelstride.design.EnergyField
import nz.fuelstride.design.ErrorState
import nz.fuelstride.design.FieldName
import nz.fuelstride.design.FuelstrideShapes
import nz.fuelstride.design.FuelstrideSymbols
import nz.fuelstride.design.FuelstrideTokens
import nz.fuelstride.design.GlassSurface
import nz.fuelstride.design.Icon
import nz.fuelstride.design.IconButton
import nz.fuelstride.design.IconButtonVariant
import nz.fuelstride.design.LocalEnergy
import nz.fuelstride.design.MacroLegend
import nz.fuelstride.design.PlateRing
import nz.fuelstride.design.RecipeCover
import nz.fuelstride.design.Role
import nz.fuelstride.design.Screen
import nz.fuelstride.design.SegmentedControl
import nz.fuelstride.design.Skeleton
import nz.fuelstride.design.Statement
import nz.fuelstride.design.Surface
import nz.fuelstride.design.SurfaceLevel
import nz.fuelstride.design.Text
import nz.fuelstride.design.TextRole
import nz.fuelstride.design.WeekDay
import nz.fuelstride.design.WeekStrip
import nz.fuelstride.design.chromeInsets
import nz.fuelstride.design.fieldHeaderShade
import nz.fuelstride.design.fieldScrim

/** The shared screen base for Fuel screens: opaque surface, glass backdrop, shell insets and Fuel's energy. */
@Composable
internal fun FuelSurface(
    modifier: Modifier = Modifier,
    chrome: @Composable BoxScope.() -> Unit = {},
    content: @Composable BoxScope.() -> Unit
) {
    CompositionLocalProvider(LocalEnergy provides Energy.Fuel) {
        Screen(modifier = modifier, chrome = chrome, content = content)
    }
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
    OnGoalSaved(viewModel::refresh)
    FuelScreen(
        state = state,
        swapState = swap,
        actions = FuelActions(
            onSelectDate = viewModel::selectDate,
            onSelectWeek = viewModel::selectWeek,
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
            onDone = { navController.popBackStack() },
            onConnectAi = {
                navController.navigate(SettingsRoutes.AI) { launchSingleTop = true }
            }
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
    val onSelectWeek: (String) -> Unit = {},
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
    var floatingHeight by remember { mutableIntStateOf(0) }
    FuelSurface(
        modifier = modifier,
        chrome = {
            if (state is FuelUiState.Content) {
                FloatingGroceryAction(
                    content = state.content,
                    isStale = state.isStale,
                    onAdd = actions.onAddToGroceryList,
                    modifier = Modifier
                        .align(Alignment.BottomEnd)
                        .padding(start = 20.dp, end = 20.dp, bottom = chrome.bottom + 12.dp)
                        .onSizeChanged { floatingHeight = it.height }
                )
            }
        }
    ) {
        when (state) {
            FuelUiState.Loading -> FuelLoading()

            FuelUiState.Empty -> EmptyState(
                title = "No meal plan yet",
                message = "Generate a week of meals to see your daily targets and recipes.",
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

            is FuelUiState.Content -> FuelContentList(
                content = state.content,
                actions = actions,
                floatingHeight = with(LocalDensity.current) { floatingHeight.toDp() }
            )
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
            .verticalScroll(rememberScrollState())
            .semantics { heading() }
    ) {
        Surface(
            modifier = Modifier.fillMaxWidth(),
            tonalLevel = SurfaceLevel.Low,
            shape = RectangleShape
        ) {
            Column(
                modifier = Modifier.padding(start = 20.dp, end = 20.dp, top = chrome.top + 20.dp, bottom = 24.dp),
                horizontalAlignment = Alignment.CenterHorizontally,
                verticalArrangement = Arrangement.spacedBy(12.dp)
            ) {
                Row(horizontalArrangement = Arrangement.spacedBy(8.dp)) {
                    repeat(7) {
                        Skeleton(
                            modifier = Modifier.weight(1f).height(44.dp),
                            shape = FuelstrideShapes.scallop,
                            contentDescription = "Loading date"
                        )
                    }
                }
                Skeleton(modifier = Modifier.fillMaxWidth().height(40.dp).padding(end = 80.dp))
                Skeleton(modifier = Modifier.fillMaxWidth().height(40.dp).padding(end = 120.dp))
                Skeleton(
                    modifier = Modifier.width(PLATE_SIZE).height(PLATE_SIZE),
                    shape = CircleShape,
                    contentDescription = "Loading targets"
                )
            }
        }
        Column(
            modifier = Modifier.padding(20.dp).padding(bottom = chrome.bottom),
            verticalArrangement = Arrangement.spacedBy(12.dp)
        ) {
            repeat(2) {
                Skeleton(
                    modifier = Modifier.fillMaxWidth().height(140.dp),
                    shape = FuelstrideShapes.heroCard,
                    contentDescription = "Loading meals"
                )
            }
        }
    }
}

@Composable
private fun FuelContentList(content: FuelContent, actions: FuelActions, floatingHeight: Dp) {
    val chrome = chromeInsets()
    val scroll = rememberScrollState()
    HeroUnderTopBar(scrolled = scroll.canScrollBackward)
    Column(
        modifier = Modifier
            .fillMaxSize()
            .verticalScroll(scroll)
    ) {
        FuelHero(content, actions)
        Column(
            modifier = Modifier
                .fillMaxWidth()
                .padding(horizontal = 20.dp)
                .padding(top = 16.dp, bottom = chrome.bottom + floatingHeight + 24.dp),
            verticalArrangement = Arrangement.spacedBy(12.dp)
        ) {
            content.targets?.let { TargetsDetail(it, content.noPlan) }
            MealsSection(content, actions)
            Button(
                text = "Generate a new week",
                onClick = actions.onGenerateWeek,
                modifier = Modifier.fillMaxWidth(),
                style = ButtonStyle.Outlined,
                role = Role.Tertiary
            )
        }
    }
}

/** The week strip, then the day's statement and plate on the Fuel field. */
@Composable
private fun FuelHero(content: FuelContent, actions: FuelActions) {
    val top = heroTopInset()
    val selectedIndex = content.days.indexOfFirst { it.date == content.selectedDate }.coerceAtLeast(0)
    val date = "${dayTitle(content.selectedDate)} ${formatDate(content.selectedDate)}"
    val statement = dayStatement(content.targets?.dayType, content.tomorrowType, content.noPlan)
    EnergyField(energy = Energy.Fuel, modifier = Modifier.fillMaxWidth()) {
        Column(
            modifier = Modifier
                .fillMaxWidth()
                .fieldScrim()
                .fieldHeaderShade(FieldName.Fuel, height = top + HEADER_SHADE)
                .padding(top = top + 8.dp, bottom = 24.dp)
                .semantics { isTraversalGroup = true }
        ) {
            if (content.weeks.size > 1) {
                WeekSwitcher(content, actions.onSelectWeek)
            }
            WeekStrip(
                days = content.days.map { day ->
                    WeekDay(
                        dayLabel = day.dayLabel,
                        dateLabel = day.dateLabel,
                        hasWorkout = day.hasMeals,
                        plannedLabel = "meals planned"
                    )
                },
                selectedIndex = selectedIndex,
                onSelect = { index -> actions.onSelectDate(content.days[index].date) },
                modifier = Modifier.padding(horizontal = 4.dp),
                label = "Meal plan days",
                onField = true
            )
            HeroSummary(content = content, date = date, statement = statement)
        }
    }
}

/** This week or the next, on a surface so it reads against the field. */
@Composable
private fun WeekSwitcher(content: FuelContent, onSelectWeek: (String) -> Unit) {
    Surface(
        modifier = Modifier
            .fillMaxWidth()
            .padding(horizontal = 20.dp)
            .padding(bottom = 12.dp),
        tonalLevel = SurfaceLevel.Container,
        shape = FuelstrideTokens.fullShape
    ) {
        SegmentedControl(
            options = content.weeks.map { it.label },
            selectedIndex = content.weeks.indexOfFirst { it.planId == content.planId },
            onSelect = { index -> onSelectWeek(content.weeks[index].planId) }
        )
    }
}

/** The one obvious thing: read as a whole, and first, by TalkBack. */
@Composable
private fun HeroSummary(content: FuelContent, date: String, statement: String) {
    val targets = content.targets
    val summary = if (targets == null) {
        "$statement $date. $NO_TARGETS"
    } else {
        "$statement $date. Target ${formatRecipeEnergy(targets.energyKJ, content.energyUnit)}. " +
            "Protein ${formatGrams(targets.proteinG)}, carbohydrate ${formatGrams(targets.carbsG)}, " +
            "fat ${formatGrams(targets.fatG)}."
    }
    Column(
        modifier = Modifier
            .fillMaxWidth()
            .testTag(FUEL_HERO_TAG)
            .clearAndSetSemantics {
                contentDescription = summary
                heading()
                traversalIndex = -1f
            },
        horizontalAlignment = Alignment.CenterHorizontally
    ) {
        Column(
            modifier = Modifier
                .fillMaxWidth()
                .padding(horizontal = 20.dp)
                .padding(top = 12.dp, bottom = 8.dp)
        ) {
            Text(text = date, role = TextRole.Eyebrow, colorRole = Role.OnField)
            Statement(text = statement, modifier = Modifier.padding(top = 4.dp), colorRole = Role.OnField)
        }
        if (targets == null) {
            Text(
                text = NO_TARGETS,
                modifier = Modifier.padding(horizontal = 20.dp, vertical = 12.dp),
                role = TextRole.BodyLarge,
                colorRole = Role.OnField
            )
        } else {
            val energy = formatRecipeEnergy(targets.energyKJ, content.energyUnit)
            val calories = content.energyUnit == EnergyUnit.KCAL
            PlateRing(
                kilojoules = energy.filter { it.isDigit() }.toLong(),
                proteinG = targets.proteinG.toFloat(),
                carbsG = targets.carbsG.toFloat(),
                fatG = targets.fatG.toFloat(),
                modifier = Modifier.padding(top = 8.dp),
                size = PLATE_SIZE,
                startFromZero = true,
                label = "Today's targets",
                unit = if (calories) "kcal" else "kJ",
                unitName = if (calories) "kilocalories" else "kilojoules",
                onField = true
            )
        }
    }
}

/** The macro key, fibre, fluid and why the day is what it is. */
@Composable
private fun TargetsDetail(targets: NutritionTargets, noPlan: Boolean) {
    Column(verticalArrangement = Arrangement.spacedBy(8.dp)) {
        MacroLegend(
            proteinG = targets.proteinG.toFloat(),
            carbsG = targets.carbsG.toFloat(),
            fatG = targets.fatG.toFloat()
        )
        Text(
            text = "Fibre ${formatGrams(targets.fibreG)} · Fluid ${formatFluid(targets.fluidMl)}",
            role = TextRole.TitleSmall,
            tabularNumbers = true
        )
        Text(
            text = "${dayTypeLabel(targets.dayType, noPlan)}. ${dayTypeExplanation(targets.dayType, noPlan)}",
            role = TextRole.BodySmall,
            colorRole = Role.OnSurfaceVariant
        )
        Text(text = WEIGHT_USED, role = TextRole.BodySmall, colorRole = Role.OnSurfaceVariant)
    }
}

@Composable
private fun MealsSection(content: FuelContent, actions: FuelActions) {
    Text(
        text = "Meals",
        modifier = Modifier
            .padding(top = 4.dp)
            .semantics { heading() },
        role = TextRole.TitleLarge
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

/** A meal with its cover on the leading third, or across the top where there isn't room. */
@Composable
private fun MealCardItem(meal: MealCard, date: String, content: FuelContent, actions: FuelActions) {
    val recipe = (meal.recipe as? MealRecipe.Ready)?.recipe
    val open: (() -> Unit)? = recipe?.let { { actions.onOpenRecipe(meal.recipeId, meal.cookServings) } }
    val largeText = LocalDensity.current.fontScale >= LARGE_TEXT
    Surface(
        modifier = Modifier.fillMaxWidth(),
        tonalLevel = SurfaceLevel.Container,
        onClick = open
    ) {
        val details: @Composable (Modifier) -> Unit = { modifier ->
            MealDetails(meal, content, actions.onRetryRecipe, { actions.onSwap(date, meal.slot) }, modifier)
        }
        BoxWithConstraints {
            val cardWidth = maxWidth
            if (cardWidth < NARROW_CARD || largeText) {
                Column {
                    MealCover(meal, recipe, Modifier.fillMaxWidth().height(96.dp))
                    details(Modifier.fillMaxWidth())
                }
            } else {
                Row(modifier = Modifier.height(IntrinsicSize.Min)) {
                    MealCover(meal, recipe, Modifier.width(cardWidth * COVER_SHARE).fillMaxHeight())
                    details(Modifier.weight(1f))
                }
            }
        }
    }
}

@Composable
private fun MealCover(meal: MealCard, recipe: Recipe?, modifier: Modifier) {
    if (recipe == null) {
        Skeleton(modifier = modifier, shape = RectangleShape, contentDescription = "Recipe cover")
    } else {
        RecipeCover(
            recipeId = meal.recipeId,
            aisles = coverAisles(recipe),
            modifier = modifier,
            shape = RectangleShape
        )
    }
}

@OptIn(ExperimentalLayoutApi::class)
@Composable
private fun MealDetails(
    meal: MealCard,
    content: FuelContent,
    onRetry: () -> Unit,
    onSwap: () -> Unit,
    modifier: Modifier
) {
    Column(modifier = modifier.padding(16.dp)) {
        Text(text = meal.slotLabel, role = TextRole.Eyebrow, colorRole = Role.Tertiary)
        MealSummary(meal = meal, onRetry = onRetry)
        FlowRow(
            modifier = Modifier
                .fillMaxWidth()
                .padding(top = 8.dp),
            horizontalArrangement = Arrangement.SpaceBetween,
            itemVerticalAlignment = Alignment.CenterVertically
        ) {
            val recipe = (meal.recipe as? MealRecipe.Ready)?.recipe
            Column {
                if (recipe != null) {
                    Text(
                        text = formatRecipeEnergy(recipe.perServing.energyKJ, content.energyUnit),
                        role = TextRole.HeadlineSmall,
                        tabularNumbers = true
                    )
                    Text(text = "per serving", role = TextRole.LabelSmall, colorRole = Role.OnSurfaceVariant)
                }
            }
            Button(text = "Swap", onClick = onSwap, style = ButtonStyle.Tonal)
        }
    }
}

@Composable
private fun MealSummary(meal: MealCard, onRetry: () -> Unit) {
    when (val recipeState = meal.recipe) {
        MealRecipe.Loading -> {
            Skeleton(
                modifier = Modifier
                    .padding(top = 4.dp)
                    .width(180.dp)
                    .height(24.dp),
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
                role = TextRole.HeadlineSmall
            )
            Text(
                text = "${recipeTimeLabel(recipe.timeMin)} · ${formatServings(meal.servings)}",
                modifier = Modifier
                    .padding(top = 2.dp)
                    .semantics {
                        contentDescription =
                            "${recipeTimeSpoken(recipe.timeMin)} · ${formatServings(meal.servings)}"
                    },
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
        symbol = FuelstrideSymbols.Refresh,
        role = Role.Tertiary
    )
}

/**
 * The screen's one floating action, on glass, with what it has to say above it: how adding the week
 * went, or that the data is saved rather than live.
 */
@Composable
private fun FloatingGroceryAction(
    content: FuelContent,
    isStale: Boolean,
    onAdd: () -> Unit,
    modifier: Modifier = Modifier
) {
    val action = content.groceryAction
    val plain = !isStale && content.message == null
    GlassSurface(modifier = modifier, shape = if (plain) FuelstrideTokens.fullShape else FuelstrideShapes.heroCard) {
        Column(
            modifier = Modifier.padding(6.dp),
            horizontalAlignment = Alignment.End,
            verticalArrangement = Arrangement.spacedBy(8.dp)
        ) {
            if (isStale) {
                FloatingNotice(
                    symbol = FuelstrideSymbols.CloudOff,
                    title = "Showing saved data",
                    detail = "This updates when you're back online."
                )
            }
            content.message?.let { message ->
                FloatingNotice(
                    symbol = if (content.messageIsError) FuelstrideSymbols.Warning else FuelstrideSymbols.CheckCircle,
                    title = message,
                    detail = (action as? GroceryAction.Success)?.let { "List: ${it.listTitle}" }
                )
            }
            Button(
                text = when (action) {
                    is GroceryAction.Submitting -> "Adding to grocery list…"
                    is GroceryAction.Success, GroceryAction.SavedOffline -> "Added to grocery list"
                    GroceryAction.Idle -> "Add week to grocery list"
                },
                onClick = onAdd,
                symbol = FuelstrideSymbols.ShoppingCart,
                enabled = action == GroceryAction.Idle,
                role = Role.TertiaryContainer
            )
        }
    }
}

@Composable
private fun FloatingNotice(symbol: ImageVector, title: String, detail: String?) {
    Row(
        modifier = Modifier
            .fillMaxWidth()
            .padding(horizontal = 8.dp, vertical = 4.dp)
            .semantics(mergeDescendants = true) { liveRegion = LiveRegionMode.Polite },
        horizontalArrangement = Arrangement.spacedBy(10.dp)
    ) {
        Icon(symbol = symbol, contentDescription = null, size = 20.dp, tintRole = Role.OnSurface)
        Column(modifier = Modifier.weight(1f)) {
            Text(text = title, role = TextRole.TitleSmall)
            if (detail != null) {
                Text(text = detail, role = TextRole.BodySmall, colorRole = Role.OnSurfaceVariant)
            }
        }
    }
}

/** Test tag for the hero's summary node. */
internal const val FUEL_HERO_TAG: String = "fuel-hero"

private const val NO_TARGETS = "Daily targets for this day aren't available yet."
private const val COVER_SHARE = 0.32f
private const val LARGE_TEXT = 1.5f
private val NARROW_CARD = 320.dp
private val PLATE_SIZE = 256.dp
private val HEADER_SHADE = 200.dp
