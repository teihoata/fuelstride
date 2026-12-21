package nz.fuelstride.design

import androidx.compose.foundation.Canvas
import androidx.compose.foundation.background
import androidx.compose.foundation.layout.Box
import androidx.compose.foundation.layout.fillMaxSize
import androidx.compose.foundation.layout.fillMaxWidth
import androidx.compose.foundation.layout.height
import androidx.compose.foundation.layout.padding
import androidx.compose.foundation.layout.size
import androidx.compose.material3.MaterialTheme
import androidx.compose.runtime.Composable
import androidx.compose.runtime.CompositionLocalProvider
import androidx.compose.ui.Alignment
import androidx.compose.ui.Modifier
import androidx.compose.ui.geometry.Offset
import androidx.compose.ui.geometry.Size
import androidx.compose.ui.platform.LocalDensity
import androidx.compose.ui.platform.testTag
import androidx.compose.ui.test.SemanticsMatcher
import androidx.compose.ui.test.hasContentDescription
import androidx.compose.ui.test.hasSetTextAction
import androidx.compose.ui.test.hasText
import androidx.compose.ui.unit.Density
import androidx.compose.ui.unit.dp

internal data class ComponentCase(
    val name: String,
    val glass: Boolean = false,
    val semantics: SemanticsMatcher,
    val content: @Composable () -> Unit
)

private const val SAMPLE_DATE_MILLIS: Long = 1797811200000L

internal val sampleWeek: List<WeekDay> = listOf(
    WeekDay("Mon", "15", hasWorkout = true, isComplete = true),
    WeekDay("Tue", "16", hasWorkout = true, isComplete = true),
    WeekDay("Wed", "17"),
    WeekDay("Thu", "18", hasWorkout = true),
    WeekDay("Fri", "19"),
    WeekDay("Sat", "20", hasWorkout = true),
    WeekDay("Sun", "21")
)

internal val componentCases: List<ComponentCase> = listOf(
    ComponentCase(
        name = "screen",
        semantics = hasText("Screen content"),
        content = {
            Box(modifier = Modifier.height(180.dp)) {
                Screen {
                    Box(modifier = Modifier.fillMaxSize()) {
                        Text(
                            text = "Screen content",
                            modifier = Modifier.padding(16.dp),
                            role = TextRole.TitleMedium
                        )
                    }
                }
            }
        }
    ),
    ComponentCase(
        name = "glass-surface",
        glass = true,
        semantics = hasText("Glass surface"),
        content = {
            GlassSurface(shape = FuelstrideTokens.fieldShape) {
                Text(
                    text = "Glass surface",
                    modifier = Modifier.padding(horizontal = 16.dp, vertical = 12.dp),
                    role = TextRole.TitleSmall
                )
            }
        }
    ),
    ComponentCase(
        name = "top-bar",
        glass = true,
        semantics = hasText("Today"),
        content = {
            Box(modifier = Modifier.fillMaxSize()) {
                GlassTopBar(
                    title = "Today",
                    modifier = Modifier.align(Alignment.TopCenter),
                    actions = {
                        IconButton(
                            symbol = FuelstrideSymbols.Settings,
                            contentDescription = "Settings",
                            onClick = {}
                        )
                    }
                )
            }
        }
    ),
    ComponentCase(
        name = "tab-bar",
        glass = true,
        semantics = hasText("Today"),
        content = {
            Box(modifier = Modifier.fillMaxSize()) {
                GlassTabBar(
                    modifier = Modifier.align(Alignment.BottomCenter),
                    items = listOf(
                        TabBarItem("Today", FuelstrideSymbols.TabToday, selected = true, onClick = {}),
                        TabBarItem("Train", FuelstrideSymbols.TabTrain, selected = false, onClick = {}),
                        TabBarItem("Fuel", FuelstrideSymbols.TabFuel, selected = false, onClick = {}),
                        TabBarItem("Shop", FuelstrideSymbols.TabShop, selected = false, onClick = {}),
                        TabBarItem("Coach", FuelstrideSymbols.TabCoach, selected = false, onClick = {})
                    )
                )
            }
        }
    ),
    ComponentCase(
        name = "surface",
        semantics = hasText("Surface"),
        content = {
            Surface(
                tonalLevel = SurfaceLevel.Container,
                modifier = Modifier.fillMaxWidth(),
                shape = FuelstrideTokens.fieldShape
            ) {
                Text(text = "Surface", modifier = Modifier.padding(16.dp))
            }
        }
    ),
    ComponentCase(
        name = "text",
        semantics = hasText("Design text"),
        content = { Text(text = "Design text", role = TextRole.HeadlineSmall) }
    ),
    ComponentCase(
        name = "icon",
        semantics = hasContentDescription("Today icon"),
        content = { Icon(symbol = FuelstrideSymbols.Today, contentDescription = "Today icon") }
    ),
    ComponentCase(
        name = "divider",
        semantics = hasContentDescription("Divider"),
        content = { Divider(modifier = Modifier.fillMaxWidth()) }
    ),
    ComponentCase(
        name = "skeleton",
        semantics = hasContentDescription("Loading"),
        content = { Skeleton(modifier = Modifier.size(width = 200.dp, height = 20.dp)) }
    ),
    ComponentCase(
        name = "button-filled",
        semantics = hasContentDescription("Filled button"),
        content = {
            Button(
                text = "Filled button",
                onClick = {},
                symbol = FuelstrideSymbols.CheckCircle
            )
        }
    ),
    ComponentCase(
        name = "button-tonal",
        semantics = hasContentDescription("Tonal button"),
        content = { Button(text = "Tonal button", onClick = {}, style = ButtonStyle.Tonal) }
    ),
    ComponentCase(
        name = "button-outlined",
        semantics = hasContentDescription("Outlined button"),
        content = { Button(text = "Outlined button", onClick = {}, style = ButtonStyle.Outlined) }
    ),
    ComponentCase(
        name = "button-text",
        semantics = hasContentDescription("Text button"),
        content = { Button(text = "Text button", onClick = {}, style = ButtonStyle.Text) }
    ),
    ComponentCase(
        name = "icon-button",
        semantics = hasContentDescription("Favourite"),
        content = { IconButton(FuelstrideSymbols.Favorite, "Favourite", {}) }
    ),
    ComponentCase(
        name = "fab",
        semantics = hasContentDescription("Add workout"),
        content = { Fab(FuelstrideSymbols.Add, "Add workout", {}) }
    ),
    ComponentCase(
        name = "fab-extended",
        semantics = hasText("Start workout"),
        content = {
            Fab(
                symbol = FuelstrideSymbols.Checklist,
                contentDescription = "Start workout",
                onClick = {},
                extendedText = "Start workout"
            )
        }
    ),
    ComponentCase(
        name = "action-cluster",
        glass = true,
        semantics = hasContentDescription("Quick actions"),
        content = {
            ActionCluster(
                actions = listOf(
                    ClusterAction(FuelstrideSymbols.Add, "Add item", {}, isPrimary = true),
                    ClusterAction(FuelstrideSymbols.Share, "Share list", {})
                )
            )
        }
    ),
    ComponentCase(
        name = "chip",
        semantics = hasText("Vegetarian"),
        content = {
            Chip(
                label = "Vegetarian",
                onClick = {},
                selected = true,
                symbol = FuelstrideSymbols.CheckCircle
            )
        }
    ),
    ComponentCase(
        name = "text-field",
        semantics = hasSetTextAction(),
        content = {
            TextField(
                value = "Porridge with berries",
                onValueChange = {},
                label = "Meal name",
                leadingSymbol = FuelstrideSymbols.RestaurantMenu,
                supportingText = "Shown on your meal plan"
            )
        }
    ),
    ComponentCase(
        name = "switch",
        semantics = hasContentDescription("Include snacks. Adds morning and afternoon snacks"),
        content = {
            Switch(
                checked = true,
                onCheckedChange = {},
                label = "Include snacks",
                supportingText = "Adds morning and afternoon snacks"
            )
        }
    ),
    ComponentCase(
        name = "slider",
        semantics = hasContentDescription("Servings"),
        content = {
            Slider(
                value = 0.6f,
                onValueChange = {},
                label = "Servings",
                valueText = "4"
            )
        }
    ),
    ComponentCase(
        name = "segmented-control",
        semantics = hasText("Easy"),
        content = {
            SegmentedControl(
                options = listOf("Rest", "Easy", "Hard"),
                selectedIndex = 1,
                onSelect = {},
                label = "Day type"
            )
        }
    ),
    ComponentCase(
        name = "date-picker",
        semantics = hasContentDescription("Plan start, 21/12/2026"),
        content = {
            DatePicker(
                selectedDateMillis = SAMPLE_DATE_MILLIS,
                onDateSelected = {},
                label = "Plan start"
            )
        }
    ),
    ComponentCase(
        name = "picker",
        semantics = hasContentDescription("Retailer, Woolworths NZ"),
        content = {
            Picker(
                options = listOf("Woolworths NZ", "New World", "Pak'nSave"),
                selectedIndex = 0,
                onSelect = {},
                label = "Retailer"
            )
        }
    ),
    ComponentCase(
        name = "stepper",
        semantics = hasContentDescription("Servings, 2"),
        content = { Stepper(value = 2, onValueChange = {}, label = "Servings") }
    ),
    ComponentCase(
        name = "card",
        semantics = hasText("Card title"),
        content = {
            Card {
                Text(text = "Card title", role = TextRole.TitleMedium)
                Text(
                    text = "Cards use the lg radius and 16dp padding.",
                    modifier = Modifier.padding(top = 4.dp),
                    role = TextRole.BodySmall,
                    colorRole = Role.OnSurfaceVariant
                )
            }
        }
    ),
    ComponentCase(
        name = "list-group",
        semantics = hasText("Today's workout"),
        content = {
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
                    trailingText = "\$84",
                    trailingSymbol = FuelstrideSymbols.ChevronRight,
                    onClick = {}
                )
            }
        }
    ),
    ComponentCase(
        name = "banner",
        semantics = hasText("Proposal waiting"),
        content = {
            Banner(
                title = "Proposal waiting",
                message = "Your new training plan is ready to review.",
                symbol = FuelstrideSymbols.Info,
                actionLabel = "Review",
                onAction = {}
            )
        }
    ),
    ComponentCase(
        name = "toast",
        glass = true,
        semantics = hasText("Saved to your pantry"),
        content = { Toast(message = "Saved to your pantry", symbol = FuelstrideSymbols.CheckCircle) }
    ),
    ComponentCase(
        name = "empty-state",
        semantics = hasText("No workouts yet"),
        content = {
            EmptyState(
                title = "No workouts yet",
                message = "Connect a source or import a file to see your training.",
                symbol = FuelstrideSymbols.Inbox,
                actionLabel = "Connect a source",
                onAction = {}
            )
        }
    ),
    ComponentCase(
        name = "error-state",
        semantics = hasText("Could not load your plan"),
        content = {
            ErrorState(
                title = "Could not load your plan",
                message = "Check your connection and try again.",
                onRetry = {}
            )
        }
    ),
    ComponentCase(
        name = "metric-tile",
        semantics = hasText("Readiness"),
        content = {
            MetricTile(
                label = "Readiness",
                value = "82",
                unit = "/ 100",
                symbol = FuelstrideSymbols.Favorite,
                deltaText = "+6 from yesterday",
                modifier = Modifier.fillMaxWidth()
            )
        }
    ),
    ComponentCase(
        name = "ring",
        semantics = hasContentDescription("Daily energy, 72%, of target"),
        content = {
            Ring(
                progress = 0.72f,
                label = "Daily energy",
                valueText = "72%",
                caption = "of target"
            )
        }
    ),
    ComponentCase(
        name = "trend-chart",
        semantics = hasContentDescription(
            "Training load chart. 3 points. Low 1, high 3, latest 3."
        ),
        content = {
            TrendChart(
                values = listOf(1f, 2f, 3f),
                label = "Training load"
            )
        }
    ),
    ComponentCase(
        name = "zone-bar",
        semantics = hasContentDescription(
            "Heart rate zones. Zone 1 14 percent, Zone 2 43 percent, Zone 3 29 percent, " +
                "Zone 4 11 percent, Zone 5 3 percent."
        ),
        content = { ZoneBar(zoneSeconds = listOf(300f, 900f, 600f, 240f, 60f)) }
    ),
    ComponentCase(
        name = "zone-bar-empty",
        semantics = hasContentDescription(
            "Heart rate zones. Zone 1 25 percent, Zone 2 0 percent, Zone 3 50 percent, " +
                "Zone 4 20 percent, Zone 5 5 percent."
        ),
        content = { ZoneBar(zoneSeconds = listOf(300f, 0f, 600f, 240f, 60f)) }
    ),
    ComponentCase(
        name = "macro-bar",
        semantics = hasContentDescription(
            "Macros. Protein 132 grams, carbohydrate 248 grams, fat 71 grams."
        ),
        content = { MacroBar(proteinG = 132f, carbsG = 248f, fatG = 71f) }
    ),
    ComponentCase(
        name = "week-strip",
        semantics = hasContentDescription("Thu 18, workout planned"),
        content = {
            WeekStrip(
                days = sampleWeek,
                selectedIndex = 2,
                onSelect = {}
            )
        }
    )
)

@Suppress("LongMethod")
@Composable
internal fun ComponentCaseFrame(case: ComponentCase, dark: Boolean, fontScale: Float) {
    FuelstrideTheme(
        settings = ThemeSettings(
            appearance = if (dark) Appearance.Dark else Appearance.Light,
            dynamicColor = false
        ),
        reduceMotion = true,
        reduceTransparency = false
    ) {
        val density = LocalDensity.current
        CompositionLocalProvider(
            LocalDensity provides Density(density = density.density, fontScale = fontScale)
        ) {
            if (case.glass) {
                Box(
                    modifier = Modifier
                        .testTag("shot")
                        .fillMaxWidth()
                        .height(200.dp)
                ) {
                    Screen(
                        chrome = {
                            Box(
                                modifier = Modifier.fillMaxSize(),
                                contentAlignment = Alignment.Center
                            ) {
                                case.content()
                            }
                        }
                    ) {
                        val colorScheme = MaterialTheme.colorScheme
                        Canvas(modifier = Modifier.fillMaxSize()) {
                            val stripeColors = listOf(
                                colorScheme.primary,
                                colorScheme.tertiary,
                                colorScheme.secondary,
                                colorScheme.primaryContainer,
                                colorScheme.tertiaryContainer
                            )
                            val stripeWidth = size.width / 10f
                            for (index in 0 until 10) {
                                drawRect(
                                    color = stripeColors[index % stripeColors.size],
                                    topLeft = Offset(index * stripeWidth, 0f),
                                    size = Size(stripeWidth, size.height)
                                )
                            }
                            drawCircle(
                                color = colorScheme.onPrimary.copy(alpha = 0.75f),
                                radius = size.height * 0.25f,
                                center = Offset(size.width * 0.3f, size.height * 0.5f)
                            )
                            drawCircle(
                                color = colorScheme.onTertiaryContainer.copy(alpha = 0.75f),
                                radius = size.height * 0.2f,
                                center = Offset(size.width * 0.75f, size.height * 0.35f)
                            )
                        }
                    }
                }
            } else {
                Box(
                    modifier = Modifier
                        .testTag("shot")
                        .fillMaxWidth()
                        .background(MaterialTheme.colorScheme.surface)
                        .padding(16.dp),
                    contentAlignment = Alignment.CenterStart
                ) {
                    case.content()
                }
            }
        }
    }
}
