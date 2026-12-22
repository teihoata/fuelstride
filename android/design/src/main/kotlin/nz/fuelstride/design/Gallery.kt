@file:Suppress("LongMethod", "LongParameterList", "MagicNumber")

package nz.fuelstride.design

import androidx.compose.foundation.layout.Arrangement
import androidx.compose.foundation.layout.Box
import androidx.compose.foundation.layout.Column
import androidx.compose.foundation.layout.ColumnScope
import androidx.compose.foundation.layout.ExperimentalLayoutApi
import androidx.compose.foundation.layout.FlowRow
import androidx.compose.foundation.layout.Row
import androidx.compose.foundation.layout.fillMaxSize
import androidx.compose.foundation.layout.fillMaxWidth
import androidx.compose.foundation.layout.height
import androidx.compose.foundation.layout.heightIn
import androidx.compose.foundation.layout.padding
import androidx.compose.foundation.layout.size
import androidx.compose.foundation.layout.width
import androidx.compose.foundation.rememberScrollState
import androidx.compose.foundation.verticalScroll
import androidx.compose.runtime.Composable
import androidx.compose.runtime.CompositionLocalProvider
import androidx.compose.runtime.getValue
import androidx.compose.runtime.mutableFloatStateOf
import androidx.compose.runtime.mutableIntStateOf
import androidx.compose.runtime.mutableStateOf
import androidx.compose.runtime.remember
import androidx.compose.runtime.setValue
import androidx.compose.ui.Alignment
import androidx.compose.ui.Modifier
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
    var checkedRow by remember { mutableStateOf(false) }

    Screen(
        modifier = modifier,
        chrome = {
            Box(
                modifier = Modifier
                    .fillMaxSize()
                    .padding(16.dp)
            ) {
                FloatingTabBar(
                    modifier = Modifier.align(Alignment.BottomCenter),
                    inset = false,
                    items = galleryTabs(selectedTab) { selectedTab = it }
                )
            }
        }
    ) {
        Box(modifier = Modifier.fillMaxSize()) {
            Column(
                modifier = Modifier
                    .fillMaxSize()
                    .verticalScroll(rememberScrollState())
                    .padding(bottom = 140.dp),
                verticalArrangement = Arrangement.spacedBy(24.dp)
            ) {
                EnergyField(
                    energy = Energy.Stride,
                    modifier = Modifier
                        .fillMaxWidth()
                        .height(420.dp)
                ) {
                    Column(
                        modifier = Modifier
                            .fillMaxSize()
                            .fieldScrim()
                            .padding(20.dp),
                        verticalArrangement = Arrangement.Center
                    ) {
                        Text(text = "Tuesday 22/12/2026", role = TextRole.Eyebrow, colorRole = Role.OnField)
                        FieldGauge()
                        Statement(
                            text = "Easy day. Keep it easy.",
                            modifier = Modifier.padding(top = 8.dp),
                            colorRole = Role.OnField
                        )
                    }
                }
                Column(
                    modifier = Modifier.padding(horizontal = 20.dp),
                    verticalArrangement = Arrangement.spacedBy(24.dp)
                ) {
                    Column(verticalArrangement = Arrangement.spacedBy(4.dp)) {
                        Text(
                            text = "Fuelstride design system v2",
                            role = TextRole.HeadlineMedium,
                            colorRole = Role.OnSurface
                        )
                        Text(
                            text = "Two energies: Stride, Fuel and Dusk.",
                            role = TextRole.BodyMedium,
                            colorRole = Role.OnSurfaceVariant
                        )
                    }
                    Section(title = "Type") {
                        FlowRow(horizontalArrangement = Arrangement.spacedBy(24.dp)) {
                            HeroNumber(
                                value = 86,
                                eyebrow = "Readiness",
                                unit = "/ 100",
                                style = HeroNumberStyle.Hero
                            )
                            HeroNumber(
                                value = 12480,
                                eyebrow = "Target",
                                unit = "kJ",
                                style = HeroNumberStyle.HeroSmall,
                                formatter = { "%,d".format(it) }
                            )
                        }
                        Statement(text = "Hard day. Eat for it.")
                        Text(text = "Section label", role = TextRole.Eyebrow, colorRole = Role.OnSurfaceVariant)
                        Text(
                            text = "Body with tabular figures 12,480",
                            role = TextRole.BodyLarge,
                            tabularNumbers = true
                        )
                        RollingNumber(
                            value = 2480L,
                            role = TextRole.HeadlineMedium,
                            startFromZero = true,
                            formatter = { "%,d".format(it) }
                        )
                    }
                    Section(title = "Fields") {
                        Row(horizontalArrangement = Arrangement.spacedBy(12.dp)) {
                            listOf(
                                FieldName.Stride to "Stride",
                                FieldName.Fuel to "Fuel",
                                FieldName.Dusk to "Dusk"
                            ).forEach { (field, label) ->
                                EnergyField(
                                    field = field,
                                    modifier = Modifier
                                        .weight(1f)
                                        .height(96.dp)
                                ) {
                                    Box(
                                        modifier = Modifier
                                            .fillMaxSize()
                                            .padding(12.dp),
                                        contentAlignment = Alignment.BottomStart
                                    ) {
                                        Text(text = label, role = TextRole.Eyebrow, colorRole = Role.OnField)
                                    }
                                }
                            }
                        }
                        EnergyField(
                            field = FieldName.Dawn,
                            modifier = Modifier
                                .fillMaxWidth()
                                .height(88.dp)
                        ) {
                            Box(
                                modifier = Modifier
                                    .fillMaxSize()
                                    .padding(12.dp),
                                contentAlignment = Alignment.CenterStart
                            ) {
                                Text(text = "Dawn", role = TextRole.Eyebrow, colorRole = Role.OnField)
                            }
                        }
                    }
                    Section(title = "Tiles and badges") {
                        Row(horizontalArrangement = Arrangement.spacedBy(8.dp)) {
                            StatTile(
                                label = "HRV",
                                value = "+15",
                                energy = Energy.Stride,
                                contentDescription = "HRV +15",
                                modifier = Modifier.weight(1f)
                            )
                            StatTile(
                                label = "Sleep",
                                value = "+8",
                                energy = Energy.Dusk,
                                contentDescription = "Sleep +8",
                                modifier = Modifier.weight(1f)
                            )
                            AvatarButton(initials = "AT", contentDescription = "Settings", onClick = {})
                        }
                        Row(horizontalArrangement = Arrangement.spacedBy(12.dp)) {
                            EnergyTile(
                                eyebrow = "Train",
                                value = "40",
                                unit = "min",
                                line = "Easy run · Zone 2",
                                actionLabel = "Done",
                                onAction = {},
                                energy = Energy.Stride,
                                modifier = Modifier.weight(1f)
                            )
                            EnergyTile(
                                eyebrow = "Fuel",
                                value = "11,200",
                                unit = "kJ",
                                line = "Next: lunch at 12:30",
                                actionLabel = "Open",
                                onAction = {},
                                energy = Energy.Fuel,
                                modifier = Modifier.weight(1f)
                            )
                        }
                        Row(horizontalArrangement = Arrangement.spacedBy(12.dp)) {
                            EnergyTile(
                                eyebrow = "Shop",
                                value = "14",
                                unit = "left",
                                line = "About $86.40",
                                actionLabel = "Open",
                                onAction = {},
                                energy = Energy.Fuel,
                                paper = true,
                                modifier = Modifier.weight(1f)
                            )
                            Row(
                                modifier = Modifier.weight(1f),
                                horizontalArrangement = Arrangement.SpaceEvenly,
                                verticalAlignment = Alignment.CenterVertically
                            ) {
                                ScallopBadge(contentDescription = "Day 12", value = "12")
                                ScallopBadge(contentDescription = "Readiness 86", value = "86", filled = true)
                                ScallopBadge(
                                    contentDescription = "Done",
                                    symbol = FuelstrideSymbols.CheckCircle,
                                    filled = true,
                                    energy = Energy.Fuel
                                )
                            }
                        }
                    }
                    Section(title = "Charts") {
                        EnergyField(
                            energy = Energy.Stride,
                            modifier = Modifier
                                .fillMaxWidth()
                                .height(190.dp)
                        ) {
                            LoadSkyline(
                                loads = listOf(55f, 92f, 0f, 40f, 70f, 100f, 30f),
                                todayIndex = 1,
                                selectedIndex = selectedDay,
                                onSelect = { selectedDay = it },
                                onField = true,
                                modifier = Modifier
                                    .fillMaxWidth()
                                    .height(180.dp)
                                    .padding(horizontal = 16.dp, vertical = 12.dp)
                            )
                        }
                        Row(
                            verticalAlignment = Alignment.CenterVertically,
                            horizontalArrangement = Arrangement.spacedBy(16.dp)
                        ) {
                            PlateRing(
                                kilojoules = 12480,
                                proteinG = 165f,
                                carbsG = 420f,
                                fatG = 95f,
                                size = 200.dp
                            )
                            Column(verticalArrangement = Arrangement.spacedBy(8.dp)) {
                                MacroBar(proteinG = 165f, carbsG = 420f, fatG = 95f, modifier = Modifier.width(160.dp))
                                TrendChart(
                                    values = listOf(32f, 41f, 38f, 52f, 48f, 61f, 58f, 67f),
                                    label = "Training load",
                                    modifier = Modifier.width(160.dp)
                                )
                            }
                        }
                        ZoneBar(zoneSeconds = listOf(300f, 900f, 600f, 240f, 60f))
                        WeekStrip(
                            days = listOf(
                                WeekDay("Mon", "15", hasWorkout = true, isComplete = true),
                                WeekDay("Tue", "16", hasWorkout = true, isComplete = true),
                                WeekDay("Wed", "17"),
                                WeekDay("Thu", "18", hasWorkout = true, energy = Energy.Dusk),
                                WeekDay("Fri", "19"),
                                WeekDay("Sat", "20", hasWorkout = true, energy = Energy.Fuel),
                                WeekDay("Sun", "21")
                            ),
                            selectedIndex = selectedDay,
                            onSelect = { selectedDay = it },
                            energy = Energy.Fuel
                        )
                    }
                    Section(title = "Recipes and shop") {
                        Row(horizontalArrangement = Arrangement.spacedBy(12.dp)) {
                            RecipeCover(
                                recipeId = "porridge-with-berries",
                                aisles = listOf(Aisle.Pantry, Aisle.DairyEggs, Aisle.Produce),
                                modifier = Modifier.size(104.dp),
                                shape = FuelstrideTokens.cardShape
                            )
                            RecipeCover(
                                recipeId = "chicken-kumara-bowl",
                                aisles = listOf(Aisle.MeatSeafood, Aisle.Produce, Aisle.Pantry),
                                modifier = Modifier.size(104.dp),
                                shape = FuelstrideTokens.cardShape
                            )
                            RecipeCover(
                                recipeId = "lentil-soup",
                                aisles = listOf(Aisle.Pantry, Aisle.Produce, Aisle.DairyEggs),
                                modifier = Modifier.size(104.dp),
                                shape = FuelstrideTokens.cardShape
                            )
                        }
                        TillTotal(
                            amountCents = 8640,
                            estimateLabel = "Estimated total · 14 items left"
                        )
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
                            ReceiptRow(
                                name = "Kūmara",
                                quantity = "1.2 kg",
                                price = "5.40",
                                checked = checkedRow,
                                onCheckedChange = { checkedRow = !checkedRow }
                            )
                            ReceiptRow(name = "Spinach", quantity = "1 bag", price = "3.90")
                            ReceiptRow(
                                name = "Rolled oats",
                                quantity = "1.5 kg",
                                note = "Best before 01/03/2027",
                                tickable = false,
                                action = ReceiptRowAction(FuelstrideSymbols.Delete, "Remove Rolled oats", {})
                            )
                            ReceiptAisleHeader(aisle = Aisle.MeatSeafood)
                            ReceiptRow(
                                name = "Chicken thighs",
                                quantity = "900 g",
                                price = "14.50",
                                checked = true,
                                isLastItem = true
                            )
                        }
                    }
                    Section(title = "Coach and states") {
                        ActivityLine(label = "Reading your active plan", symbol = FuelstrideSymbols.Timer)
                        ComposerBar(
                            value = "",
                            onValueChange = {},
                            onSend = {},
                            canSend = false,
                            label = "Message the coach",
                            sendDescription = "Send message",
                            energy = Energy.Dusk,
                            header = { Eyebrow(text = "General guidance, not medical advice.") }
                        )
                        ScallopProgress(current = 3, total = 9, colorRole = Role.OnSurface)
                        SeedSwatch(seed = GeneratedTokens.Seed.BRAND, label = "Brand", selected = true, onClick = {})
                        Bubble(
                            text = "HRV is up 6 ms and you slept 7 h 42. You're good for today's tempo session.",
                            author = BubbleAuthor.Coach
                        )
                        Bubble(
                            text = "Can I move the long run to Saturday?",
                            author = BubbleAuthor.User,
                            energy = Energy.Dusk
                        )
                        Bubble(
                            text = "Yes. Saturday keeps two easy days before it.",
                            author = BubbleAuthor.Coach,
                            streaming = true
                        )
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
                                text = "Thu: Long run 90 min → Easy 40 min\nSat: Easy 40 min → Long run 90 min",
                                role = TextRole.BodyMedium,
                                colorRole = Role.OnSurfaceVariant
                            )
                        }
                        HeroCard {
                            Text(
                                text = "Tuesday · Threshold",
                                role = TextRole.Eyebrow,
                                colorRole = Role.Tertiary
                            )
                            Text(
                                text = "Tempo intervals",
                                modifier = Modifier.padding(top = 4.dp),
                                role = TextRole.TitleLarge,
                                colorRole = Role.OnSurface
                            )
                            HeroNumber(
                                value = 52,
                                unit = "min",
                                style = HeroNumberStyle.HeroSmall,
                                modifier = Modifier.padding(top = 6.dp)
                            )
                            Text(
                                text = "4 × 8 min at threshold, 2 min easy between.",
                                modifier = Modifier.padding(top = 8.dp),
                                role = TextRole.BodyMedium,
                                colorRole = Role.OnSurfaceVariant
                            )
                        }
                        CompositionLocalProvider(LocalEnergy provides Energy.Fuel) {
                            EmptyState(
                                title = "No meals planned yet",
                                message = "Generate a week and we'll fill your days.",
                                actionLabel = "Plan a week",
                                onAction = {},
                                modifier = Modifier.heightIn(min = 420.dp)
                            )
                        }
                        CompositionLocalProvider(LocalEnergy provides Energy.Dusk) {
                            ErrorState(
                                title = "Could not load your plan",
                                message = "Check your connection and try again.",
                                onRetry = {}
                            )
                        }
                    }
                    Section(title = "Chrome and controls") {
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
                        Row(verticalAlignment = Alignment.CenterVertically) {
                            FloatingTabBar(
                                rail = true,
                                inset = false,
                                items = galleryTabs(selectedTab) { selectedTab = it }
                            )
                            Column(
                                modifier = Modifier
                                    .weight(1f)
                                    .padding(start = 16.dp),
                                verticalArrangement = Arrangement.spacedBy(12.dp)
                            ) {
                                Button(text = "Filled", onClick = {}, symbol = FuelstrideSymbols.CheckCircle)
                                Button(text = "Tonal", onClick = {}, style = ButtonStyle.Tonal)
                                Button(text = "Outlined", onClick = {}, style = ButtonStyle.Outlined)
                                FlowRow(horizontalArrangement = Arrangement.spacedBy(8.dp)) {
                                    IconButton(FuelstrideSymbols.Favorite, "Favourite", {})
                                    IconButton(FuelstrideSymbols.Add, "Add", {}, variant = IconButtonVariant.Filled)
                                    Chip(
                                        label = "Vegetarian",
                                        onClick = { chipSelected = !chipSelected },
                                        selected = chipSelected,
                                        symbol = FuelstrideSymbols.CheckCircle
                                    )
                                }
                                Toast(message = "Saved to your pantry", symbol = FuelstrideSymbols.CheckCircle)
                                Toast(message = "Workout marked done.", actionLabel = "Dismiss", onAction = {})
                            }
                        }
                    }
                    Section(title = "Primitives and inputs") {
                        Text(text = "Headline small", role = TextRole.HeadlineSmall)
                        Divider()
                        Surface(tonalLevel = SurfaceLevel.Container, modifier = Modifier.fillMaxWidth()) {
                            Text(
                                text = "Surface container",
                                modifier = Modifier.padding(12.dp),
                                role = TextRole.LabelMedium
                            )
                        }
                        FlowRow(
                            horizontalArrangement = Arrangement.spacedBy(8.dp),
                            verticalArrangement = Arrangement.spacedBy(8.dp)
                        ) {
                            Fab(FuelstrideSymbols.Add, "Add workout", {})
                            ActionCluster(
                                actions = listOf(
                                    ClusterAction(FuelstrideSymbols.Add, "Add item", {}, isPrimary = true),
                                    ClusterAction(FuelstrideSymbols.Share, "Share list", {})
                                )
                            )
                            ActionCluster(
                                actions = listOf(
                                    ClusterAction(FuelstrideSymbols.Checklist, "Pantry", {}, label = "Pantry"),
                                    ClusterAction(FuelstrideSymbols.Camera, "Scan", {
                                    }, isPrimary = true, label = "Scan")
                                )
                            )
                            Chip(label = "Under 30 min", onClick = {}, symbol = FuelstrideSymbols.Timer)
                        }
                        TextField(
                            value = textFieldValue,
                            onValueChange = { textFieldValue = it },
                            label = "Meal name",
                            leadingSymbol = FuelstrideSymbols.RestaurantMenu,
                            supportingText = "Shown on your meal plan"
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
                                text = "Ordinary cards use the lg radius and 20dp padding.",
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
                        Row(horizontalArrangement = Arrangement.spacedBy(12.dp)) {
                            MetricTile(
                                label = "Readiness",
                                value = "82",
                                unit = "/ 100",
                                symbol = FuelstrideSymbols.Favorite,
                                deltaText = "+6 from yesterday",
                                modifier = Modifier.weight(1f)
                            )
                            Ring(
                                progress = 0.72f,
                                label = "Daily energy",
                                valueText = "72%",
                                caption = "of target"
                            )
                        }
                        Skeleton(modifier = Modifier.size(width = 200.dp, height = 20.dp))
                        Button(
                            text = "Open sheet",
                            onClick = { sheetVisible = true },
                            style = ButtonStyle.Outlined
                        )
                    }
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
private fun FieldGauge() {
    ArcGauge(
        value = 86,
        label = "Readiness",
        size = 180.dp
    )
}

@Composable
private fun galleryTabs(selected: Int, onSelect: (Int) -> Unit): List<FloatingTabItem> {
    val items = listOf(
        Triple("Today", Energy.Stride, TabGlyph.Today),
        Triple("Train", Energy.Stride, TabGlyph.Train),
        Triple("Fuel", Energy.Fuel, TabGlyph.Fuel),
        Triple("Shop", Energy.Fuel, TabGlyph.Shop),
        Triple("Coach", Energy.Dusk, TabGlyph.Coach)
    )
    return items.mapIndexed { index, (label, energy, glyph) ->
        FloatingTabItem(
            label = label,
            energy = energy,
            glyph = glyph,
            selected = index == selected,
            onClick = { onSelect(index) }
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
