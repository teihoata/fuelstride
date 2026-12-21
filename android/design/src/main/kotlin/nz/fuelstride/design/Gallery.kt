package nz.fuelstride.design

import androidx.compose.foundation.Canvas
import androidx.compose.foundation.background
import androidx.compose.foundation.layout.Arrangement
import androidx.compose.foundation.layout.Box
import androidx.compose.foundation.layout.Column
import androidx.compose.foundation.layout.ColumnScope
import androidx.compose.foundation.layout.ExperimentalLayoutApi
import androidx.compose.foundation.layout.FlowRow
import androidx.compose.foundation.layout.Row
import androidx.compose.foundation.layout.fillMaxSize
import androidx.compose.foundation.layout.fillMaxWidth
import androidx.compose.foundation.layout.padding
import androidx.compose.foundation.layout.size
import androidx.compose.foundation.rememberScrollState
import androidx.compose.foundation.verticalScroll
import androidx.compose.material3.MaterialTheme
import androidx.compose.runtime.Composable
import androidx.compose.runtime.getValue
import androidx.compose.runtime.mutableFloatStateOf
import androidx.compose.runtime.mutableIntStateOf
import androidx.compose.runtime.mutableStateOf
import androidx.compose.runtime.remember
import androidx.compose.runtime.setValue
import androidx.compose.ui.Alignment
import androidx.compose.ui.Modifier
import androidx.compose.ui.geometry.Offset
import androidx.compose.ui.graphics.Brush
import androidx.compose.ui.unit.dp

/**
 * A gallery showing every component in docs/DESIGN_LANGUAGE.md §8 with the given appearance
 * settings. Used for design review, appearance previews and screenshot tests.
 */
@Composable
public fun DesignGallery(
    modifier: Modifier = Modifier,
    settings: ThemeSettings = ThemeSettings(),
    reduceMotion: Boolean = false,
    reduceTransparency: Boolean = false
) {
    FuelstrideTheme(
        settings = settings,
        reduceMotion = reduceMotion,
        reduceTransparency = reduceTransparency
    ) {
        GalleryContent(modifier = modifier)
    }
}

@Suppress("LongMethod")
@OptIn(ExperimentalLayoutApi::class)
@Composable
private fun GalleryContent(modifier: Modifier = Modifier) {
    val colorScheme = MaterialTheme.colorScheme
    var textFieldValue by remember { mutableStateOf("Porridge with berries") }
    var switchChecked by remember { mutableStateOf(true) }
    var sliderValue by remember { mutableFloatStateOf(0.6f) }
    var segmentIndex by remember { mutableIntStateOf(1) }
    var dateMillis by remember { mutableStateOf<Long?>(DATE_MILLIS) }
    var pickerIndex by remember { mutableIntStateOf(0) }
    var stepperValue by remember { mutableIntStateOf(2) }
    var selectedDay by remember { mutableIntStateOf(2) }
    var chipSelected by remember { mutableStateOf(true) }
    var selectedTab by remember { mutableIntStateOf(0) }
    var sheetVisible by remember { mutableStateOf(false) }

    Screen(
        modifier = modifier,
        chrome = {
            Box(
                modifier = Modifier
                    .fillMaxSize()
                    .padding(16.dp)
            ) {
                GlassSurface(
                    modifier = Modifier
                        .align(Alignment.TopCenter)
                        .fillMaxWidth(),
                    shape = FuelstrideTokens.fieldShape
                ) {
                    Row(
                        modifier = Modifier.padding(horizontal = 16.dp, vertical = 12.dp),
                        verticalAlignment = Alignment.CenterVertically,
                        horizontalArrangement = Arrangement.spacedBy(8.dp)
                    ) {
                        Icon(
                            symbol = FuelstrideSymbols.Settings,
                            contentDescription = null,
                            tintRole = Role.Primary
                        )
                        Text(text = "GlassSurface", role = TextRole.TitleSmall, colorRole = Role.OnSurface)
                    }
                }
                Column(
                    modifier = Modifier.align(Alignment.BottomCenter),
                    horizontalAlignment = Alignment.CenterHorizontally,
                    verticalArrangement = Arrangement.spacedBy(8.dp)
                ) {
                    Toast(message = "Saved to your pantry", symbol = FuelstrideSymbols.CheckCircle)
                    ActionCluster(
                        actions = listOf(
                            ClusterAction(
                                symbol = FuelstrideSymbols.Add,
                                contentDescription = "Add item",
                                onClick = {},
                                isPrimary = true
                            ),
                            ClusterAction(
                                symbol = FuelstrideSymbols.Share,
                                contentDescription = "Share list",
                                onClick = {}
                            ),
                            ClusterAction(
                                symbol = FuelstrideSymbols.Camera,
                                contentDescription = "Scan receipt",
                                onClick = {}
                            )
                        )
                    )
                }
            }
        }
    ) {
        Box(modifier = Modifier.fillMaxSize()) {
            Box(
                modifier = Modifier
                    .fillMaxSize()
                    .background(
                        Brush.verticalGradient(
                            listOf(
                                colorScheme.primaryContainer,
                                colorScheme.tertiaryContainer,
                                colorScheme.surface
                            )
                        )
                    )
            )
            Canvas(modifier = Modifier.fillMaxSize()) {
                drawCircle(
                    color = colorScheme.primary.copy(alpha = 0.25f),
                    radius = size.width * 0.45f,
                    center = Offset(size.width * 0.15f, size.height * 0.2f)
                )
                drawCircle(
                    color = colorScheme.tertiary.copy(alpha = 0.25f),
                    radius = size.width * 0.35f,
                    center = Offset(size.width * 0.85f, size.height * 0.45f)
                )
            }
            Column(
                modifier = Modifier
                    .fillMaxSize()
                    .verticalScroll(rememberScrollState())
                    .padding(horizontal = 16.dp)
                    .padding(top = 80.dp, bottom = 220.dp),
                verticalArrangement = Arrangement.spacedBy(24.dp)
            ) {
                Column(verticalArrangement = Arrangement.spacedBy(4.dp)) {
                    Text(
                        text = "Fuelstride design system",
                        role = TextRole.HeadlineMedium,
                        colorRole = Role.OnSurface
                    )
                    Text(
                        text = "Content is Material. Chrome is glass.",
                        role = TextRole.BodyMedium,
                        colorRole = Role.OnSurfaceVariant
                    )
                }

                Section(title = "Chrome") {
                    GlassTopBar(
                        title = "Today",
                        actions = {
                            IconButton(
                                symbol = FuelstrideSymbols.Settings,
                                contentDescription = "Settings",
                                onClick = {}
                            )
                        }
                    )
                    GlassTabBar(
                        items = listOf(
                            TabBarItem("Today", FuelstrideSymbols.TabToday, selectedTab == 0) {
                                selectedTab = 0
                            },
                            TabBarItem("Train", FuelstrideSymbols.TabTrain, selectedTab == 1) {
                                selectedTab = 1
                            },
                            TabBarItem("Fuel", FuelstrideSymbols.TabFuel, selectedTab == 2) {
                                selectedTab = 2
                            },
                            TabBarItem("Shop", FuelstrideSymbols.TabShop, selectedTab == 3) {
                                selectedTab = 3
                            },
                            TabBarItem("Coach", FuelstrideSymbols.TabCoach, selectedTab == 4) {
                                selectedTab = 4
                            }
                        )
                    )
                }

                Section(title = "Primitives") {
                    Text(text = "Headline small", role = TextRole.HeadlineSmall)
                    Text(text = "Title medium", role = TextRole.TitleMedium)
                    Text(
                        text = "Body medium with a longer line that wraps at large font sizes.",
                        role = TextRole.BodyMedium
                    )
                    Text(text = "Label large", role = TextRole.LabelLarge)
                    FlowRow(horizontalArrangement = Arrangement.spacedBy(12.dp)) {
                        Icon(FuelstrideSymbols.Today, contentDescription = "Today")
                        Icon(FuelstrideSymbols.TabTrain, contentDescription = "Train")
                        Icon(FuelstrideSymbols.TabFuel, contentDescription = "Fuel")
                        Icon(FuelstrideSymbols.TabShop, contentDescription = "Shop")
                        Icon(FuelstrideSymbols.TabCoach, contentDescription = "Coach")
                    }
                    Divider()
                    Skeleton(modifier = Modifier.size(width = 200.dp, height = 20.dp))
                    SurfaceLevel.entries.forEach { level ->
                        Surface(
                            tonalLevel = level,
                            modifier = Modifier.fillMaxWidth(),
                            shape = FuelstrideTokens.fieldShape
                        ) {
                            Text(
                                text = level.name,
                                modifier = Modifier.padding(horizontal = 12.dp, vertical = 8.dp),
                                role = TextRole.LabelMedium
                            )
                        }
                    }
                }

                Section(title = "Actions") {
                    FlowRow(
                        horizontalArrangement = Arrangement.spacedBy(8.dp),
                        verticalArrangement = Arrangement.spacedBy(8.dp)
                    ) {
                        Button(text = "Filled", onClick = {}, symbol = FuelstrideSymbols.CheckCircle)
                        Button(text = "Tonal", onClick = {}, style = ButtonStyle.Tonal)
                        Button(text = "Outlined", onClick = {}, style = ButtonStyle.Outlined)
                        Button(text = "Text", onClick = {}, style = ButtonStyle.Text)
                    }
                    FlowRow(
                        horizontalArrangement = Arrangement.spacedBy(8.dp),
                        verticalArrangement = Arrangement.spacedBy(8.dp)
                    ) {
                        IconButton(FuelstrideSymbols.Favorite, "Favourite", {})
                        IconButton(FuelstrideSymbols.Add, "Add", {}, variant = IconButtonVariant.Filled)
                        IconButton(FuelstrideSymbols.Edit, "Edit", {}, variant = IconButtonVariant.Tonal)
                        IconButton(FuelstrideSymbols.Delete, "Delete", {}, variant = IconButtonVariant.Outlined)
                    }
                    FlowRow(
                        horizontalArrangement = Arrangement.spacedBy(12.dp),
                        verticalArrangement = Arrangement.spacedBy(8.dp)
                    ) {
                        Fab(FuelstrideSymbols.Add, "Add workout", {})
                        Fab(
                            symbol = FuelstrideSymbols.Checklist,
                            contentDescription = "Start workout",
                            onClick = {},
                            extendedText = "Start workout"
                        )
                    }
                    FlowRow(
                        horizontalArrangement = Arrangement.spacedBy(8.dp),
                        verticalArrangement = Arrangement.spacedBy(8.dp)
                    ) {
                        Chip(
                            label = "Vegetarian",
                            onClick = { chipSelected = !chipSelected },
                            selected = chipSelected,
                            symbol = FuelstrideSymbols.CheckCircle
                        )
                        Chip(label = "Under 30 min", onClick = {}, symbol = FuelstrideSymbols.Timer)
                    }
                }

                Section(title = "Inputs") {
                    TextField(
                        value = textFieldValue,
                        onValueChange = { textFieldValue = it },
                        label = "Meal name",
                        leadingSymbol = FuelstrideSymbols.RestaurantMenu,
                        supportingText = "Shown on your meal plan"
                    )
                    TextField(
                        value = "Not a number",
                        onValueChange = {},
                        label = "Protein",
                        errorMessage = "Enter grams as a number"
                    )
                    Switch(
                        checked = switchChecked,
                        onCheckedChange = { switchChecked = it },
                        label = "Include snacks",
                        supportingText = "Adds morning and afternoon snacks"
                    )
                    Slider(
                        value = sliderValue,
                        onValueChange = { sliderValue = it },
                        label = "Servings",
                        valueText = "${(sliderValue * 6).toInt() + 1}"
                    )
                    SegmentedControl(
                        options = listOf("Rest", "Easy", "Hard"),
                        selectedIndex = segmentIndex,
                        onSelect = { segmentIndex = it },
                        label = "Day type"
                    )
                    DatePicker(
                        selectedDateMillis = dateMillis,
                        onDateSelected = { dateMillis = it },
                        label = "Plan start"
                    )
                    Picker(
                        options = listOf("Woolworths NZ", "New World", "Pak'nSave"),
                        selectedIndex = pickerIndex,
                        onSelect = { pickerIndex = it },
                        label = "Retailer"
                    )
                    Stepper(
                        value = stepperValue,
                        onValueChange = { stepperValue = it },
                        label = "Servings"
                    )
                }

                Section(title = "Containers") {
                    Card {
                        Text(text = "Card", role = TextRole.TitleMedium)
                        Text(
                            text = "Cards sit on opaque tonal surfaces with a 28dp radius.",
                            modifier = Modifier.padding(top = 4.dp),
                            role = TextRole.BodySmall,
                            colorRole = Role.OnSurfaceVariant
                        )
                    }
                    ListGroup {
                        ListRow(
                            headline = "Today's workout",
                            supportingText = "45 min easy run",
                            leadingSymbol = FuelstrideSymbols.DirectionsRun,
                            trailingSymbol = FuelstrideSymbols.ChevronRight,
                            onClick = {}
                        )
                        Divider()
                        ListRow(
                            headline = "Grocery list",
                            supportingText = "12 items",
                            leadingSymbol = FuelstrideSymbols.ShoppingBasket,
                            trailingText = "$84",
                            trailingSymbol = FuelstrideSymbols.ChevronRight,
                            onClick = {}
                        )
                    }
                    Banner(
                        title = "Proposal waiting",
                        message = "Your new training plan is ready to review.",
                        symbol = FuelstrideSymbols.Info,
                        actionLabel = "Review",
                        onAction = {}
                    )
                    Button(
                        text = "Open sheet",
                        onClick = { sheetVisible = true },
                        style = ButtonStyle.Outlined
                    )
                    EmptyState(
                        title = "No workouts yet",
                        message = "Connect a source or import a file to see your training.",
                        symbol = FuelstrideSymbols.Inbox,
                        actionLabel = "Connect a source",
                        onAction = {}
                    )
                    ErrorState(
                        title = "Could not load your plan",
                        message = "Check your connection and try again.",
                        onRetry = {}
                    )
                }

                Section(title = "Data") {
                    MetricTile(
                        label = "Readiness",
                        value = "82",
                        unit = "/ 100",
                        symbol = FuelstrideSymbols.Favorite,
                        deltaText = "+6 from yesterday",
                        modifier = Modifier.fillMaxWidth()
                    )
                    MetricTile(
                        label = "Active energy",
                        value = "2,140",
                        unit = "kJ",
                        symbol = FuelstrideSymbols.Bolt,
                        modifier = Modifier.fillMaxWidth()
                    )
                    Ring(
                        progress = 0.72f,
                        label = "Daily energy",
                        valueText = "72%",
                        caption = "of target"
                    )
                    TrendChart(
                        values = listOf(32f, 41f, 38f, 52f, 48f, 61f, 58f, 67f),
                        label = "Training load"
                    )
                    ZoneBar(zoneSeconds = listOf(300f, 900f, 600f, 240f, 60f))
                    MacroBar(proteinG = 132f, carbsG = 248f, fatG = 71f)
                    WeekStrip(
                        days = listOf(
                            WeekDay("Mon", "15", hasWorkout = true, isComplete = true),
                            WeekDay("Tue", "16", hasWorkout = true, isComplete = true),
                            WeekDay("Wed", "17"),
                            WeekDay("Thu", "18", hasWorkout = true),
                            WeekDay("Fri", "19"),
                            WeekDay("Sat", "20", hasWorkout = true),
                            WeekDay("Sun", "21")
                        ),
                        selectedIndex = selectedDay,
                        onSelect = { selectedDay = it }
                    )
                }
            }
        }
    }
    Sheet(
        visible = sheetVisible,
        onDismissRequest = { sheetVisible = false },
        title = "Sheet"
    ) {
        Text(
            text = "Creation flows open as a bottom sheet.",
            role = TextRole.BodyMedium,
            colorRole = Role.OnSurfaceVariant
        )
        Button(
            text = "Done",
            onClick = { sheetVisible = false },
            modifier = Modifier.padding(top = 16.dp)
        )
    }
}

@Composable
private fun Section(title: String, content: @Composable ColumnScope.() -> Unit) {
    Column(verticalArrangement = Arrangement.spacedBy(8.dp)) {
        Text(text = title, role = TextRole.TitleLarge, colorRole = Role.OnSurface)
        Column(
            modifier = Modifier.fillMaxWidth(),
            verticalArrangement = Arrangement.spacedBy(12.dp),
            content = content
        )
    }
}

private const val DATE_MILLIS: Long = 1797811200000L
