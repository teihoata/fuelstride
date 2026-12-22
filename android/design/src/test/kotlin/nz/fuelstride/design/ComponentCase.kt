@file:OptIn(androidx.compose.foundation.layout.ExperimentalLayoutApi::class)

package nz.fuelstride.design

import androidx.compose.foundation.Canvas
import androidx.compose.foundation.background
import androidx.compose.foundation.layout.Arrangement
import androidx.compose.foundation.layout.Box
import androidx.compose.foundation.layout.Column
import androidx.compose.foundation.layout.ExperimentalLayoutApi
import androidx.compose.foundation.layout.FlowRow
import androidx.compose.foundation.layout.Row
import androidx.compose.foundation.layout.fillMaxSize
import androidx.compose.foundation.layout.fillMaxWidth
import androidx.compose.foundation.layout.height
import androidx.compose.foundation.layout.padding
import androidx.compose.foundation.layout.size
import androidx.compose.foundation.layout.width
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
import androidx.compose.ui.test.hasTestTag
import androidx.compose.ui.test.hasText
import androidx.compose.ui.unit.Density
import androidx.compose.ui.unit.Dp
import androidx.compose.ui.unit.dp

internal data class ComponentCase(
    val name: String,
    val glass: Boolean = false,
    val height: Dp? = null,
    val bleed: Boolean = false,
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
        name = "icon-button-filled",
        semantics = hasContentDescription("Add"),
        content = { IconButton(FuelstrideSymbols.Add, "Add", {}, variant = IconButtonVariant.Filled) }
    ),
    ComponentCase(
        name = "icon-button-tonal",
        semantics = hasContentDescription("Edit"),
        content = { IconButton(FuelstrideSymbols.Edit, "Edit", {}, variant = IconButtonVariant.Tonal) }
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
    ),
    ComponentCase(
        name = "energy-field-stride",
        bleed = true,
        height = 220.dp,
        semantics = hasText("Easy day. Keep it easy."),
        content = {
            EnergyField(energy = Energy.Stride, modifier = Modifier.fillMaxSize()) {
                Column(
                    modifier = Modifier
                        .fillMaxSize()
                        .fieldScrim()
                        .padding(20.dp),
                    verticalArrangement = Arrangement.Center
                ) {
                    Text(text = "Readiness", role = TextRole.Eyebrow, colorRole = Role.OnField)
                    Statement(
                        text = "Easy day. Keep it easy.",
                        modifier = Modifier.padding(top = 8.dp),
                        colorRole = Role.OnField
                    )
                }
            }
        }
    ),
    ComponentCase(
        name = "energy-field-fuel",
        bleed = true,
        height = 220.dp,
        semantics = hasText("Hard day. Eat for it."),
        content = {
            EnergyField(energy = Energy.Fuel, modifier = Modifier.fillMaxSize()) {
                Box(
                    modifier = Modifier
                        .fillMaxSize()
                        .fieldScrim()
                        .padding(20.dp),
                    contentAlignment = Alignment.CenterStart
                ) {
                    Statement(text = "Hard day. Eat for it.", colorRole = Role.OnField)
                }
            }
        }
    ),
    ComponentCase(
        name = "energy-field-dusk",
        bleed = true,
        height = 220.dp,
        semantics = hasText("Rest. You earned it."),
        content = {
            EnergyField(energy = Energy.Dusk, modifier = Modifier.fillMaxSize()) {
                Box(
                    modifier = Modifier
                        .fillMaxSize()
                        .fieldScrim()
                        .padding(20.dp),
                    contentAlignment = Alignment.CenterStart
                ) {
                    Statement(text = "Rest. You earned it.", colorRole = Role.OnField)
                }
            }
        }
    ),
    ComponentCase(
        name = "energy-field-dawn",
        bleed = true,
        height = 220.dp,
        semantics = hasText("Fuelstride"),
        content = {
            EnergyField(field = FieldName.Dawn, modifier = Modifier.fillMaxSize()) {
                Box(modifier = Modifier.fillMaxSize(), contentAlignment = Alignment.Center) {
                    Text(text = "Fuelstride", role = TextRole.Statement, colorRole = Role.OnField)
                }
            }
        }
    ),
    ComponentCase(
        name = "hero-number",
        semantics = hasContentDescription("86"),
        content = {
            HeroNumber(
                value = 86,
                eyebrow = "Readiness",
                unit = "/ 100",
                startFromZero = true
            )
        }
    ),
    ComponentCase(
        name = "hero-number-small",
        semantics = hasContentDescription("12,480"),
        content = {
            HeroNumber(
                value = 12480,
                eyebrow = "Target",
                unit = "kJ",
                style = HeroNumberStyle.HeroSmall,
                formatter = { "%,d".format(it) }
            )
        }
    ),
    ComponentCase(
        name = "statement",
        semantics = hasText("Hard day. Eat for it."),
        content = { Statement(text = "Hard day. Eat for it.") }
    ),
    ComponentCase(
        name = "arc-gauge",
        bleed = true,
        height = 280.dp,
        semantics = hasContentDescription("Readiness, 86 out of 100."),
        content = {
            EnergyField(energy = Energy.Stride, modifier = Modifier.fillMaxSize()) {
                Box(modifier = Modifier.fillMaxSize(), contentAlignment = Alignment.Center) {
                    ArcGauge(value = 86, label = "Readiness", startFromZero = true)
                }
            }
        }
    ),
    ComponentCase(
        name = "scallop-badge-empty",
        semantics = hasContentDescription("Day 12"),
        content = { ScallopBadge(contentDescription = "Day 12", value = "12") }
    ),
    ComponentCase(
        name = "scallop-badge-filled",
        semantics = hasContentDescription("Readiness 86"),
        content = { ScallopBadge(contentDescription = "Readiness 86", value = "86", filled = true) }
    ),
    ComponentCase(
        name = "scallop-badge-glyph",
        semantics = hasContentDescription("Done"),
        content = {
            ScallopBadge(
                contentDescription = "Done",
                symbol = FuelstrideSymbols.CheckCircle,
                filled = true,
                energy = Energy.Fuel
            )
        }
    ),
    ComponentCase(
        name = "energy-tile-stride",
        semantics = hasContentDescription("Done"),
        content = {
            EnergyTile(
                eyebrow = "Train",
                value = "40",
                unit = "min",
                line = "Easy run · Zone 2",
                actionLabel = "Done",
                onAction = {},
                energy = Energy.Stride
            )
        }
    ),
    ComponentCase(
        name = "energy-tile-fuel",
        semantics = hasContentDescription("Open"),
        content = {
            EnergyTile(
                eyebrow = "Fuel",
                value = "11,200",
                unit = "kJ",
                line = "Next: lunch at 12:30",
                actionLabel = "Open",
                onAction = {},
                energy = Energy.Fuel
            )
        }
    ),
    ComponentCase(
        name = "energy-tile-dusk",
        semantics = hasContentDescription("Open"),
        content = {
            EnergyTile(
                eyebrow = "Rest",
                value = "8",
                unit = "h",
                line = "Sleep goal tonight",
                actionLabel = "Open",
                onAction = {},
                energy = Energy.Dusk
            )
        }
    ),
    ComponentCase(
        name = "arc-gauge-no-data",
        bleed = true,
        height = 280.dp,
        semantics = hasContentDescription("Readiness, not available."),
        content = {
            EnergyField(energy = Energy.Stride, modifier = Modifier.fillMaxSize()) {
                Box(modifier = Modifier.fillMaxSize(), contentAlignment = Alignment.Center) {
                    ArcGauge(value = null, label = "Readiness", caption = "Readiness")
                }
            }
        }
    ),
    ComponentCase(
        name = "hero-top-bar",
        bleed = true,
        height = 120.dp,
        semantics = hasContentDescription("Settings"),
        content = {
            EnergyField(energy = Energy.Fuel, modifier = Modifier.fillMaxSize()) {
                HeroTopBar(title = "Today", glass = false) {
                    AvatarButton(initials = "AT", contentDescription = "Settings", onClick = {})
                }
            }
        }
    ),
    ComponentCase(
        name = "hero-top-bar-scrolled",
        glass = true,
        height = 120.dp,
        semantics = hasText("Today"),
        content = {
            Box(modifier = Modifier.fillMaxSize()) {
                HeroTopBar(title = "Today", glass = true) {
                    AvatarButton(initials = null, contentDescription = "Settings", onClick = {}, glass = false)
                }
            }
        }
    ),
    ComponentCase(
        name = "stat-tile",
        semantics = hasContentDescription("HRV +15"),
        content = {
            StatTile(label = "HRV", value = "+15", energy = Energy.Stride, contentDescription = "HRV +15")
        }
    ),
    ComponentCase(
        name = "toast-action",
        glass = true,
        semantics = hasText("Workout marked done."),
        content = { Toast(message = "Workout marked done.", actionLabel = "Dismiss", onAction = {}) }
    ),
    ComponentCase(
        name = "energy-tile-two-actions",
        semantics = hasContentDescription("Skip"),
        content = {
            EnergyTile(
                eyebrow = "Train",
                value = "40",
                unit = "min",
                line = "Easy run",
                actionLabel = "Done",
                onAction = {},
                secondaryLabel = "Skip",
                onSecondary = {},
                energy = Energy.Stride
            )
        }
    ),
    ComponentCase(
        name = "energy-tile-paper",
        semantics = hasContentDescription("Open"),
        content = {
            EnergyTile(
                eyebrow = "Shop",
                value = "14",
                unit = "left",
                line = "About $86.40",
                actionLabel = "Open",
                onAction = {},
                energy = Energy.Fuel,
                paper = true
            )
        }
    ),
    ComponentCase(
        name = "load-skyline",
        bleed = true,
        height = 200.dp,
        semantics = hasContentDescription(
            "Training load for the week. M 55, T 92, W rest day, T 40, F 70, S 100, S 30."
        ),
        content = {
            EnergyField(energy = Energy.Stride, modifier = Modifier.fillMaxSize()) {
                LoadSkyline(
                    loads = listOf(55f, 92f, 0f, 40f, 70f, 100f, 30f),
                    todayIndex = 1,
                    selectedIndex = 1,
                    onSelect = {},
                    onField = true,
                    modifier = Modifier
                        .fillMaxWidth()
                        .height(190.dp)
                        .padding(horizontal = 16.dp, vertical = 12.dp)
                )
            }
        }
    ),
    ComponentCase(
        name = "plate-ring",
        semantics = hasContentDescription(
            "Macros. Protein 165 grams, carbohydrate 420 grams, fat 95 grams. Energy 12,480 kilojoules."
        ),
        content = {
            PlateRing(
                kilojoules = 12480,
                proteinG = 165f,
                carbsG = 420f,
                fatG = 95f,
                size = 220.dp,
                startFromZero = true
            )
        }
    ),
    ComponentCase(
        name = "recipe-cover-arcs",
        semantics = hasTestTag("shot"),
        content = {
            RecipeCover(
                recipeId = "chicken-kumara-bowl",
                aisles = listOf(Aisle.MeatSeafood, Aisle.Produce, Aisle.Pantry),
                modifier = Modifier.size(160.dp)
            )
        }
    ),
    ComponentCase(
        name = "recipe-cover-circles",
        semantics = hasTestTag("shot"),
        content = {
            RecipeCover(
                recipeId = "porridge-with-berries",
                aisles = listOf(Aisle.Pantry, Aisle.DairyEggs, Aisle.Produce),
                modifier = Modifier.size(160.dp)
            )
        }
    ),
    ComponentCase(
        name = "recipe-cover-bands",
        semantics = hasTestTag("shot"),
        content = {
            RecipeCover(
                recipeId = "lentil-soup",
                aisles = listOf(Aisle.Pantry, Aisle.Produce, Aisle.DairyEggs),
                modifier = Modifier.size(160.dp)
            )
        }
    ),
    ComponentCase(
        name = "receipt-row-unticked",
        semantics = hasContentDescription("Kūmara, 1.2 kg, 5.40"),
        content = {
            ReceiptList {
                ReceiptRow(name = "Kūmara", quantity = "1.2 kg", price = "5.40")
            }
        }
    ),
    ComponentCase(
        name = "receipt-row-ticked",
        semantics = hasContentDescription("Chicken thighs, 900 g, 14.50"),
        content = {
            ReceiptList {
                ReceiptRow(
                    name = "Chicken thighs",
                    quantity = "900 g",
                    price = "14.50",
                    checked = true,
                    isLastItem = true
                )
            }
        }
    ),
    ComponentCase(
        name = "receipt-list",
        semantics = hasText("PRODUCE"),
        content = {
            ReceiptList(
                header = {
                    FlowRow(
                        modifier = Modifier.fillMaxWidth(),
                        horizontalArrangement = Arrangement.SpaceBetween
                    ) {
                        Text(text = "Fuelstride", role = TextRole.Eyebrow)
                        Text(text = "Week of 21/12/2026", role = TextRole.Eyebrow)
                    }
                }
            ) {
                ReceiptAisleHeader(aisle = Aisle.Produce)
                ReceiptRow(name = "Kūmara", quantity = "1.2 kg", price = "5.40")
                ReceiptRow(name = "Spinach", quantity = "1 bag", price = "3.90")
                ReceiptAisleHeader(aisle = Aisle.Pantry)
                ReceiptRow(name = "Rolled oats", quantity = "1.5 kg", price = "6.20")
            }
        }
    ),
    ComponentCase(
        name = "till-total",
        semantics = hasContentDescription("86.40"),
        content = {
            TillTotal(
                amountCents = 8640,
                estimateLabel = "Estimated total · 14 items left",
                startFromZero = true
            )
        }
    ),
    ComponentCase(
        name = "ticket",
        semantics = hasText("Move the long run to Saturday"),
        content = {
            Ticket(
                title = "Move the long run to Saturday",
                eyebrow = "Proposal · training plan",
                energy = Energy.Dusk,
                acceptLabel = "Accept",
                onAccept = {},
                declineLabel = "Not now",
                onDecline = {}
            ) {
                Text(
                    text = "2 changes this week",
                    role = TextRole.BodyMedium,
                    colorRole = Role.OnSurfaceVariant
                )
            }
        }
    ),
    ComponentCase(
        name = "bubble-coach",
        semantics = hasText("HRV is up 6 ms and you slept 7 h 42."),
        content = {
            Bubble(
                text = "HRV is up 6 ms and you slept 7 h 42.",
                author = BubbleAuthor.Coach
            )
        }
    ),
    ComponentCase(
        name = "bubble-user",
        semantics = hasText("Can I move the long run to Saturday?"),
        content = {
            Bubble(
                text = "Can I move the long run to Saturday?",
                author = BubbleAuthor.User,
                energy = Energy.Dusk
            )
        }
    ),
    ComponentCase(
        name = "bubble-streaming",
        semantics = hasText("Yes. Saturday keeps two easy days before it."),
        content = {
            Bubble(
                text = "Yes. Saturday keeps two easy days before it.",
                author = BubbleAuthor.Coach,
                streaming = true
            )
        }
    ),
    ComponentCase(
        name = "rolling-number",
        semantics = hasContentDescription("2,480"),
        content = {
            RollingNumber(
                value = 2480L,
                role = TextRole.HeadlineMedium,
                startFromZero = true,
                formatter = { "%,d".format(it) }
            )
        }
    ),
    ComponentCase(
        name = "floating-tab-bar",
        glass = true,
        height = 120.dp,
        semantics = hasText("Today"),
        content = {
            Box(modifier = Modifier.fillMaxSize()) {
                FloatingTabBar(
                    modifier = Modifier.align(Alignment.BottomCenter),
                    items = sampleTabs(0) {}
                )
            }
        }
    ),
    ComponentCase(
        name = "floating-tab-bar-fuel",
        glass = true,
        height = 120.dp,
        semantics = hasText("Fuel"),
        content = {
            Box(modifier = Modifier.fillMaxSize()) {
                FloatingTabBar(
                    modifier = Modifier.align(Alignment.BottomCenter),
                    items = sampleTabs(2) {}
                )
            }
        }
    ),
    ComponentCase(
        name = "floating-tab-bar-rail",
        glass = true,
        height = 340.dp,
        semantics = hasText("Today"),
        content = {
            Box(modifier = Modifier.fillMaxSize(), contentAlignment = Alignment.CenterStart) {
                FloatingTabBar(
                    rail = true,
                    items = sampleTabs(0) {}
                )
            }
        }
    ),
    ComponentCase(
        name = "empty-state-scallop",
        bleed = true,
        height = 560.dp,
        semantics = hasText("No meals planned yet"),
        content = {
            CompositionLocalProvider(LocalEnergy provides Energy.Fuel) {
                EmptyState(
                    title = "No meals planned yet",
                    message = "Generate a week and we'll fill your days.",
                    actionLabel = "Plan a week",
                    onAction = {},
                    shape = StateShape.Scallop
                )
            }
        }
    ),
    ComponentCase(
        name = "empty-state-arc",
        bleed = true,
        height = 560.dp,
        semantics = hasText("No workouts yet"),
        content = {
            CompositionLocalProvider(LocalEnergy provides Energy.Stride) {
                EmptyState(
                    title = "No workouts yet",
                    message = "Connect a source or import a file to see your training.",
                    actionLabel = "Connect a source",
                    onAction = {},
                    shape = StateShape.Arc
                )
            }
        }
    ),
    ComponentCase(
        name = "empty-state-chevron",
        bleed = true,
        height = 560.dp,
        semantics = hasText("Nothing here yet"),
        content = {
            CompositionLocalProvider(LocalEnergy provides Energy.Dusk) {
                EmptyState(
                    title = "Nothing here yet",
                    message = "Try again in a moment.",
                    actionLabel = "Refresh",
                    onAction = {},
                    shape = StateShape.Chevron
                )
            }
        }
    ),
    ComponentCase(
        name = "error-state",
        bleed = true,
        height = 560.dp,
        semantics = hasText("Could not load your plan"),
        content = {
            CompositionLocalProvider(LocalEnergy provides Energy.Dusk) {
                ErrorState(
                    title = "Could not load your plan",
                    message = "Check your connection and try again.",
                    onRetry = {},
                    shape = StateShape.Arc
                )
            }
        }
    ),
    ComponentCase(
        name = "hero-card",
        semantics = hasText("Tempo intervals"),
        content = {
            HeroCard {
                Text(text = "Tuesday · Threshold", role = TextRole.Eyebrow, colorRole = Role.Tertiary)
                Text(
                    text = "Tempo intervals",
                    modifier = Modifier.padding(top = 4.dp),
                    role = TextRole.TitleLarge
                )
                HeroNumber(value = 52, unit = "min", style = HeroNumberStyle.HeroSmall)
                Text(
                    text = "4 × 8 min at threshold, 2 min easy between.",
                    modifier = Modifier.padding(top = 8.dp),
                    role = TextRole.BodyMedium,
                    colorRole = Role.OnSurfaceVariant
                )
            }
        }
    ),
    ComponentCase(
        name = "week-strip-energies",
        semantics = hasContentDescription("Sat 20, workout planned"),
        content = {
            WeekStrip(
                days = listOf(
                    WeekDay("Mon", "15", hasWorkout = true, isComplete = true),
                    WeekDay("Tue", "16"),
                    WeekDay("Wed", "17"),
                    WeekDay("Thu", "18", hasWorkout = true, energy = Energy.Dusk),
                    WeekDay("Fri", "19"),
                    WeekDay("Sat", "20", hasWorkout = true, energy = Energy.Fuel),
                    WeekDay("Sun", "21")
                ),
                selectedIndex = 1,
                onSelect = {},
                energy = Energy.Fuel
            )
        }
    ),
    ComponentCase(
        name = "fuel-hero-field",
        bleed = true,
        height = 420.dp,
        semantics = hasContentDescription("Thu 18, meals planned"),
        content = {
            EnergyField(energy = Energy.Fuel, modifier = Modifier.fillMaxSize()) {
                Column(
                    modifier = Modifier.fillMaxWidth().fieldHeaderShade(FieldName.Fuel, height = 140.dp),
                    horizontalAlignment = Alignment.CenterHorizontally
                ) {
                    WeekStrip(
                        days = listOf(WeekDay("Wed", "17"), WeekDay("Thu", "18", true, plannedLabel = "meals planned")),
                        selectedIndex = 1,
                        onSelect = {},
                        energy = Energy.Fuel,
                        onField = true
                    )
                    PlateRing(
                        kilojoules = 12480,
                        proteinG = 165f,
                        carbsG = 420f,
                        fatG = 95f,
                        size = 240.dp,
                        onField = true
                    )
                }
            }
        }
    ),
    ComponentCase(
        name = "recipe-cover-hero",
        bleed = true,
        semantics = hasText("Overnight oats with berries"),
        content = {
            RecipeCoverHero(
                recipeId = "porridge-with-berries",
                aisles = listOf(Aisle.Pantry, Aisle.DairyEggs, Aisle.Produce),
                title = "Overnight oats with berries"
            )
        }
    ),
    ComponentCase(
        name = "receipt-list-ingredients",
        semantics = hasContentDescription("Rolled oats, 80 g"),
        content = {
            ReceiptList {
                ReceiptRow(name = "Rolled oats", quantity = "80 g", tickable = false)
                ReceiptRow(name = "Milk", quantity = "250 ml", tickable = false)
            }
        }
    ),
    ComponentCase(
        name = "macro-legend",
        semantics = hasText("Protein 165 g"),
        content = {
            MacroLegend(proteinG = 165f, carbsG = 420f, fatG = 95f)
        }
    ),
    ComponentCase(
        name = "eyebrow-and-activity",
        semantics = hasText("Your data"),
        content = {
            Column(verticalArrangement = Arrangement.spacedBy(12.dp)) {
                Eyebrow(text = "Your data")
                ActivityLine(
                    label = "Looking at your last 4 weeks",
                    symbol = FuelstrideSymbols.CheckCircle,
                    colorRole = Role.Secondary
                )
            }
        }
    ),
    ComponentCase(
        name = "composer-bar",
        semantics = hasText("Not medical advice."),
        content = {
            ComposerBar(
                value = "",
                onValueChange = {},
                onSend = {},
                canSend = true,
                label = "Message the coach",
                sendDescription = "Send message",
                energy = Energy.Dusk,
                header = { Eyebrow(text = "Not medical advice.") }
            )
        }
    ),
    ComponentCase(
        name = "scallop-progress",
        semantics = hasContentDescription("Step 3 of 9"),
        content = { ScallopProgress(current = 3, total = 9, colorRole = Role.OnSurface) }
    ),
    ComponentCase(
        name = "seed-swatch",
        semantics = hasText("Ocean"),
        content = {
            FlowRow(horizontalArrangement = Arrangement.spacedBy(8.dp)) {
                SeedSwatch(seed = GeneratedTokens.Seed.BRAND, label = "Brand", selected = true, onClick = {})
                SeedSwatch(seed = GeneratedTokens.Seed.OCEAN, label = "Ocean", selected = false, onClick = {})
                SeedSwatch(seed = GeneratedTokens.Seed.VIOLET, label = "Violet", selected = false, onClick = {})
            }
        }
    )
)

private fun sampleTabs(selected: Int, onSelect: (Int) -> Unit): List<FloatingTabItem> {
    val tabs = listOf(
        Triple("Today", Energy.Stride, TabGlyph.Today),
        Triple("Train", Energy.Stride, TabGlyph.Train),
        Triple("Fuel", Energy.Fuel, TabGlyph.Fuel),
        Triple("Shop", Energy.Fuel, TabGlyph.Shop),
        Triple("Coach", Energy.Dusk, TabGlyph.Coach)
    )
    return tabs.mapIndexed { index, (label, energy, glyph) ->
        FloatingTabItem(label, energy, glyph, selected = index == selected) { onSelect(index) }
    }
}

@Suppress("LongMethod")
@Composable
internal fun ComponentCaseFrame(case: ComponentCase, dark: Boolean, fontScale: Float) {
    FuelstrideTheme(
        settings = ThemeSettings(
            appearance = if (dark) Appearance.Dark else Appearance.Light,
            dynamicColor = false
        ),
        reduceMotion = true,
        reduceTransparency = true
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
                        .height(case.height ?: 200.dp)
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
            } else if (case.bleed) {
                Box(
                    modifier = Modifier
                        .testTag("shot")
                        .fillMaxWidth()
                        .background(MaterialTheme.colorScheme.surface)
                        .then(if (case.height != null) Modifier.height(case.height) else Modifier)
                ) {
                    case.content()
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
