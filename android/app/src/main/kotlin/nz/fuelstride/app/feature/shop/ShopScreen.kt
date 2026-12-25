@file:Suppress("TooManyFunctions", "LongParameterList")

package nz.fuelstride.app.feature.shop

import androidx.activity.compose.BackHandler
import androidx.compose.foundation.horizontalScroll
import androidx.compose.foundation.layout.Arrangement
import androidx.compose.foundation.layout.Box
import androidx.compose.foundation.layout.BoxWithConstraints
import androidx.compose.foundation.layout.Column
import androidx.compose.foundation.layout.FlowRow
import androidx.compose.foundation.layout.PaddingValues
import androidx.compose.foundation.layout.Row
import androidx.compose.foundation.layout.fillMaxSize
import androidx.compose.foundation.layout.fillMaxWidth
import androidx.compose.foundation.layout.height
import androidx.compose.foundation.layout.heightIn
import androidx.compose.foundation.layout.padding
import androidx.compose.foundation.lazy.LazyColumn
import androidx.compose.foundation.rememberScrollState
import androidx.compose.foundation.verticalScroll
import androidx.compose.runtime.Composable
import androidx.compose.runtime.CompositionLocalProvider
import androidx.compose.runtime.getValue
import androidx.compose.runtime.key
import androidx.compose.runtime.mutableStateOf
import androidx.compose.runtime.remember
import androidx.compose.runtime.saveable.rememberSaveable
import androidx.compose.runtime.setValue
import androidx.compose.ui.Alignment
import androidx.compose.ui.Modifier
import androidx.compose.ui.layout.onSizeChanged
import androidx.compose.ui.platform.LocalContext
import androidx.compose.ui.platform.LocalDensity
import androidx.compose.ui.platform.testTag
import androidx.compose.ui.semantics.contentDescription
import androidx.compose.ui.semantics.heading
import androidx.compose.ui.semantics.isTraversalGroup
import androidx.compose.ui.semantics.semantics
import androidx.compose.ui.semantics.traversalIndex
import androidx.compose.ui.unit.Dp
import androidx.compose.ui.unit.dp
import androidx.lifecycle.compose.collectAsStateWithLifecycle
import androidx.lifecycle.viewmodel.compose.viewModel
import androidx.lifecycle.viewmodel.initializer
import androidx.lifecycle.viewmodel.viewModelFactory
import androidx.navigation.NavGraphBuilder
import androidx.navigation.NavHostController
import androidx.navigation.compose.composable
import nz.fuelstride.app.AppDependencies
import nz.fuelstride.app.FuelstrideApplication
import nz.fuelstride.app.feature.settings.SettingsRoutes
import nz.fuelstride.app.navigation.TopLevelDestination
import nz.fuelstride.core.formatMoney
import nz.fuelstride.core.model.Aisle
import nz.fuelstride.core.model.GroceryItem
import nz.fuelstride.core.model.GroceryList
import nz.fuelstride.core.model.GroceryListEstimateResponse
import nz.fuelstride.core.model.PriceEstimate
import nz.fuelstride.core.model.PriceEstimateBasis
import nz.fuelstride.core.model.Retailer
import nz.fuelstride.core.repository.LoadErrorKind
import nz.fuelstride.design.ActionCluster
import nz.fuelstride.design.Aisle as DesignAisle
import nz.fuelstride.design.Banner
import nz.fuelstride.design.Button
import nz.fuelstride.design.ButtonStyle
import nz.fuelstride.design.Chip
import nz.fuelstride.design.ClusterAction
import nz.fuelstride.design.EmptyState
import nz.fuelstride.design.Energy
import nz.fuelstride.design.ErrorState
import nz.fuelstride.design.FuelstrideSymbols
import nz.fuelstride.design.IconButton
import nz.fuelstride.design.LocalEnergy
import nz.fuelstride.design.ReceiptAisleHeader
import nz.fuelstride.design.ReceiptList
import nz.fuelstride.design.ReceiptRow
import nz.fuelstride.design.ReceiptRowAction
import nz.fuelstride.design.Role
import nz.fuelstride.design.Screen
import nz.fuelstride.design.Sheet
import nz.fuelstride.design.Skeleton
import nz.fuelstride.design.Statement
import nz.fuelstride.design.Text
import nz.fuelstride.design.TextRole
import nz.fuelstride.design.TillTotal
import nz.fuelstride.design.Toast
import nz.fuelstride.design.chromeInsets
import nz.fuelstride.design.energyGlow
import nz.fuelstride.design.slideOnMove

/** The Shop tab's navigation graph: the list, pantry, price book and receipt scan. */
fun NavGraphBuilder.shopGraph(navController: NavHostController) {
    composable(TopLevelDestination.Shop.route) {
        ShopFlow(
            onConnectAi = {
                navController.navigate(SettingsRoutes.AI) { launchSingleTop = true }
            }
        )
    }
}

private enum class ShopDestination {
    LIST,
    PANTRY,
    PRICE_BOOK,
    RECEIPT
}

@Composable
private fun ShopFlow(onConnectAi: () -> Unit = {}) {
    var destinationName by rememberSaveable { mutableStateOf(ShopDestination.LIST.name) }
    var receiptReturnName by rememberSaveable { mutableStateOf(ShopDestination.LIST.name) }
    val destination = ShopDestination.valueOf(destinationName)

    fun goBack() {
        destinationName = when (destination) {
            ShopDestination.RECEIPT -> receiptReturnName
            else -> ShopDestination.LIST.name
        }
    }

    BackHandler(enabled = destination != ShopDestination.LIST) { goBack() }

    when (destination) {
        ShopDestination.LIST -> ShopRoute(
            onOpenPantry = { destinationName = ShopDestination.PANTRY.name },
            onOpenPriceBook = { destinationName = ShopDestination.PRICE_BOOK.name },
            onScanReceipt = {
                receiptReturnName = ShopDestination.LIST.name
                destinationName = ShopDestination.RECEIPT.name
            }
        )

        ShopDestination.PANTRY -> PantryRoute(onBack = { destinationName = ShopDestination.LIST.name })

        ShopDestination.PRICE_BOOK -> PriceBookRoute(
            onBack = { destinationName = ShopDestination.LIST.name },
            onScanReceipt = {
                receiptReturnName = ShopDestination.PRICE_BOOK.name
                destinationName = ShopDestination.RECEIPT.name
            }
        )

        ShopDestination.RECEIPT -> ReceiptRoute(
            onBack = { goBack() },
            onDone = { goBack() },
            onConnectAi = onConnectAi
        )
    }
}

@Composable
internal fun rememberContainer(): AppDependencies {
    val application = LocalContext.current.applicationContext as FuelstrideApplication
    return application.container
}

@Composable
internal fun rememberShopGateway(): ShopGateway {
    val container = rememberContainer()
    return remember(container) { container.shopGateway }
}

@Composable
private fun ShopRoute(onOpenPantry: () -> Unit, onOpenPriceBook: () -> Unit, onScanReceipt: () -> Unit) {
    val gateway = rememberShopGateway()
    val viewModel: ShopViewModel = viewModel(
        factory = viewModelFactory { initializer { ShopViewModel(gateway) } }
    )
    val state by viewModel.state.collectAsStateWithLifecycle()
    val systemActions = rememberShopSystemActions()
    val callbacks = ShopCallbacks(
        openPantry = onOpenPantry,
        openPriceBook = onOpenPriceBook,
        scanReceipt = onScanReceipt,
        retry = viewModel::retry,
        toggleItem = viewModel::toggleItem,
        selectRetailer = viewModel::selectRetailer,
        syncNow = viewModel::syncNow,
        share = { viewModel.shareText()?.let(systemActions::share) },
        copy = {
            viewModel.shareText()?.let { text ->
                systemActions.copy("Shopping list", text)
                viewModel.notify("List copied.")
            }
        },
        searchAt = { retailer, item ->
            val url = searchUrl(retailer, item.name)
            if (url == null) {
                viewModel.notify("No online search page for ${retailerDisplayName(retailer)}.")
            } else {
                systemActions.openUrl(url)
            }
        },
        alreadyHaveIt = viewModel::alreadyHaveIt,
        dismissNotice = viewModel::dismissNotice
    )
    ShopContent(state = state, callbacks = callbacks)
}

/** Callbacks from the Shop tab to its actions, grouped to keep the screen composable small. */
data class ShopCallbacks(
    val openPantry: () -> Unit = {},
    val openPriceBook: () -> Unit = {},
    val scanReceipt: () -> Unit = {},
    val retry: () -> Unit = {},
    val toggleItem: (GroceryItem) -> Unit = {},
    val selectRetailer: (Retailer) -> Unit = {},
    val syncNow: () -> Unit = {},
    val share: () -> Unit = {},
    val copy: () -> Unit = {},
    val searchAt: (Retailer, GroceryItem) -> Unit = { _, _ -> },
    val alreadyHaveIt: (GroceryItem) -> Unit = {},
    val dismissNotice: () -> Unit = {}
)

/** Everything under the Shop tab belongs to the Fuel energy. */
@Composable
internal fun ShopEnergy(content: @Composable () -> Unit) {
    CompositionLocalProvider(LocalEnergy provides Energy.Fuel, content = content)
}

/** The stateless Shop tab, used by the app and the screenshot tests. */
@Composable
fun ShopContent(state: ShopListState, callbacks: ShopCallbacks, modifier: Modifier = Modifier) {
    val chrome = chromeInsets()
    val density = LocalDensity.current
    var clusterHeight by remember { mutableStateOf(0.dp) }
    val bottomClearance = chrome.bottom + clusterHeight + 16.dp
    ShopEnergy {
        Screen(modifier = modifier) {
            Box(modifier = Modifier.fillMaxSize().energyGlow()) {
                when (state) {
                    ShopListState.Loading -> ShopLoading(bottomClearance)
                    ShopListState.Empty -> ShopEmpty(bottomClearance)
                    is ShopListState.Error -> ShopError(state, callbacks.retry, bottomClearance)
                    is ShopListState.Content -> ShopListBody(state.data, callbacks, bottomClearance)
                }
                ActionCluster(
                    actions = shopActions(callbacks),
                    modifier = Modifier
                        .align(Alignment.BottomCenter)
                        .padding(start = 12.dp, end = 12.dp, bottom = chrome.bottom + 8.dp)
                        .onSizeChanged { clusterHeight = with(density) { it.height.toDp() } },
                    description = "Pantry, price book and receipts"
                )
            }
        }
    }
}

private fun shopActions(callbacks: ShopCallbacks): List<ClusterAction> = listOf(
    ClusterAction(FuelstrideSymbols.Checklist, "Pantry", callbacks.openPantry, label = "Pantry"),
    ClusterAction(FuelstrideSymbols.ReceiptLong, "Price book", callbacks.openPriceBook, label = "Price book"),
    ClusterAction(
        FuelstrideSymbols.Camera,
        "Scan receipt",
        callbacks.scanReceipt,
        isPrimary = true,
        label = "Scan receipt"
    )
)

/** The loading skeleton, in the shape of the total and the receipt under it. */
@Composable
private fun ShopLoading(bottomClearance: Dp) {
    val chrome = chromeInsets()
    Column(
        modifier = Modifier
            .fillMaxSize()
            .padding(top = chrome.top, bottom = bottomClearance)
            .verticalScroll(rememberScrollState())
            .padding(horizontal = 20.dp, vertical = 16.dp),
        verticalArrangement = Arrangement.spacedBy(12.dp)
    ) {
        Text("Loading your shop list…", role = TextRole.Eyebrow, colorRole = Role.Tertiary)
        Skeleton(modifier = Modifier.fillMaxWidth(0.8f).height(88.dp))
        ReceiptList(modifier = Modifier.padding(top = 8.dp)) {
            repeat(LOADING_ROWS) {
                Skeleton(modifier = Modifier.padding(vertical = 10.dp).fillMaxWidth().height(24.dp))
            }
        }
    }
}

private const val LOADING_ROWS: Int = 6

@Composable
private fun ShopEmpty(bottomClearance: Dp) {
    CentredState(bottomClearance) {
        EmptyState(
            title = "No shopping list yet",
            message = "Add the week from Fuel and your list will appear here."
        )
    }
}

@Composable
private fun ShopError(state: ShopListState.Error, onRetry: () -> Unit, bottomClearance: Dp) {
    val message = when (state.kind) {
        LoadErrorKind.OFFLINE -> "You're offline and there is no saved list yet. Connect to load your list."
        LoadErrorKind.API -> state.message ?: "Something went wrong loading your list."
    }
    CentredState(bottomClearance) {
        ErrorState(title = "Couldn't load your list", message = message, onRetry = onRetry)
    }
}

/** Centres an empty or error state between the bars, scrolling when large text makes it taller. */
@Composable
private fun CentredState(bottomClearance: Dp, content: @Composable () -> Unit) {
    val chrome = chromeInsets()
    BoxWithConstraints(modifier = Modifier.fillMaxSize().padding(top = chrome.top, bottom = bottomClearance)) {
        Column(
            modifier = Modifier
                .fillMaxWidth()
                .verticalScroll(rememberScrollState())
                .heightIn(min = maxHeight),
            verticalArrangement = Arrangement.Center
        ) {
            content()
        }
    }
}

@Composable
@Suppress("LongMethod")
private fun ShopListBody(data: ShopListData, callbacks: ShopCallbacks, bottomClearance: Dp) {
    val chrome = chromeInsets()
    var selectedId by rememberSaveable { mutableStateOf<String?>(null) }
    val selected = data.list.items.firstOrNull { it.id == selectedId }
    Box(modifier = Modifier.fillMaxSize()) {
        LazyColumn(
            modifier = Modifier.fillMaxSize(),
            contentPadding = PaddingValues(
                start = 20.dp,
                end = 20.dp,
                top = chrome.top + 8.dp,
                bottom = bottomClearance + 16.dp
            ),
            verticalArrangement = Arrangement.spacedBy(12.dp)
        ) {
            if (data.pendingSyncCount > 0) {
                item(key = "pending") {
                    Banner(
                        title = pendingTitle(data.pendingSyncCount),
                        message = "They're saved on this phone and will sync when you're back online.",
                        symbol = FuelstrideSymbols.CloudOff,
                        role = Role.SurfaceContainerHigh,
                        actionLabel = "Sync now",
                        onAction = callbacks.syncNow
                    )
                }
            } else if (data.refreshFailed) {
                item(key = "stale") {
                    Banner(
                        title = "Couldn't refresh",
                        message = "Showing saved data.",
                        symbol = FuelstrideSymbols.CloudOff,
                        role = Role.SurfaceContainerHigh,
                        actionLabel = "Try again",
                        onAction = callbacks.retry
                    )
                }
            }
            item(key = "retailers") { RetailerChips(data, callbacks.selectRetailer) }
            item(key = "total") { ShopTotal(data) }
            item(key = "receipt") {
                ShoppingReceipt(data, callbacks, onActions = { selectedId = it.id })
            }
        }
        if (data.notice != null) {
            Toast(
                message = data.notice,
                modifier = Modifier
                    .align(Alignment.BottomCenter)
                    .padding(start = 16.dp, end = 16.dp, bottom = bottomClearance)
            )
        }
    }
    if (selected != null) {
        ItemActionsSheet(
            item = selected,
            retailer = data.list.retailer,
            onDismiss = { selectedId = null },
            onSearch = { retailer ->
                selectedId = null
                callbacks.searchAt(retailer, selected)
            },
            onAlreadyHaveIt = {
                selectedId = null
                callbacks.alreadyHaveIt(selected)
            }
        )
    }
}

private fun pendingTitle(count: Int): String =
    if (count == 1) "1 change waiting to sync" else "$count changes waiting to sync"

/** The retailers as a row of chips, scrolled sideways; the chosen one is filled with Fuel. */
@Composable
private fun RetailerChips(data: ShopListData, onSelect: (Retailer) -> Unit) {
    Column {
        if (data.list.retailer == null) {
            Text(text = "Choose a retailer", role = TextRole.Eyebrow, colorRole = Role.OnSurfaceVariant)
        }
        Row(
            modifier = Modifier
                .fillMaxWidth()
                .horizontalScroll(rememberScrollState())
                .semantics { contentDescription = "Retailer" },
            horizontalArrangement = Arrangement.spacedBy(8.dp)
        ) {
            data.retailerOptions.forEach { retailer ->
                Chip(
                    label = retailerDisplayName(retailer),
                    onClick = { if (retailer != data.list.retailer) onSelect(retailer) },
                    selected = retailer == data.list.retailer
                )
            }
        }
    }
}

/** The one obvious thing on the tab: the estimated total. TalkBack reaches it first. */
@Composable
private fun ShopTotal(data: ShopListData) {
    val estimate = data.estimate
    val priced = estimate != null && hasPricedItems(estimate)
    val unpriced = unpricedNote(unpricedItemCount(data.list, estimate))
    Column(
        modifier = Modifier
            .fillMaxWidth()
            .testTag(SHOP_TOTAL_TAG)
            .semantics {
                isTraversalGroup = true
                traversalIndex = -1f
            }
    ) {
        if (estimate == null || !hasPricedItems(estimate)) {
            Statement(text = "No estimate yet", colorRole = Role.OnSurface)
            if (unpriced != null) {
                Text(
                    text = unpriced,
                    modifier = Modifier.padding(top = 4.dp),
                    role = TextRole.BodyMedium,
                    colorRole = Role.OnSurfaceVariant
                )
            }
            Text(
                text = "Add prices in your price book and we'll estimate the list.",
                modifier = Modifier.padding(top = 4.dp),
                role = TextRole.BodyMedium,
                colorRole = Role.OnSurfaceVariant
            )
        } else {
            TillTotal(
                amountCents = stillToBuyCents(estimate, data.list.items),
                estimateLabel = estimateSummary(estimate.items.map { it.estimate })
            )
            if (unpriced != null) {
                Text(
                    text = unpriced,
                    modifier = Modifier.padding(top = 4.dp),
                    role = TextRole.BodyMedium,
                    colorRole = Role.OnSurfaceVariant
                )
            }
        }
        Text(
            text = itemsLeftLine(data.list.items, hasEstimate = priced),
            modifier = Modifier.padding(top = 2.dp),
            role = TextRole.TitleMedium
        )
    }
}

internal const val SHOP_TOTAL_TAG: String = "shop-total"

private fun itemCountLabel(list: GroceryList): String {
    val total = list.items.size
    val checked = list.items.count { it.checked }
    return if (total == 1) "1 item · $checked ticked off" else "$total items · $checked ticked off"
}

/** One line of the shopping receipt: an aisle tab, or an item. The key keeps a row as it moves. */
private sealed interface ReceiptEntry {
    val key: String

    data class Tab(override val key: String, val aisle: DesignAisle, val label: String) : ReceiptEntry

    data class Line(val item: GroceryItem) : ReceiptEntry {
        override val key: String = item.id
    }
}

/** Items still to get, grouped by aisle, then everything ticked under "In the trolley". */
private fun receiptEntries(items: List<GroceryItem>): List<ReceiptEntry> {
    val (trolley, wanted) = items.partition { it.checked }
    val entries = mutableListOf<ReceiptEntry>()
    groupByAisle(wanted).forEach { (aisle, inAisle) ->
        entries += ReceiptEntry.Tab(aisle.name, aisle.receiptAisle(), aisleLabel(aisle))
        entries += inAisle.map { ReceiptEntry.Line(it) }
    }
    if (trolley.isNotEmpty()) {
        entries += ReceiptEntry.Tab("trolley", DesignAisle.Household, "In the trolley")
        entries += groupByAisle(trolley).flatMap { it.second }.map { ReceiptEntry.Line(it) }
    }
    return entries
}

private fun Aisle.receiptAisle(): DesignAisle = when (this) {
    Aisle.PRODUCE -> DesignAisle.Produce
    Aisle.BAKERY -> DesignAisle.Bakery
    Aisle.MEAT_SEAFOOD -> DesignAisle.MeatSeafood
    Aisle.DAIRY_EGGS -> DesignAisle.DairyEggs
    Aisle.CHILLED -> DesignAisle.Chilled
    Aisle.FROZEN -> DesignAisle.Frozen
    Aisle.PANTRY -> DesignAisle.Pantry
    Aisle.DRINKS -> DesignAisle.Drinks
    Aisle.HEALTH -> DesignAisle.Health
    Aisle.HOUSEHOLD -> DesignAisle.Household
    Aisle.OTHER -> DesignAisle.Other
}

@Composable
private fun ShoppingReceipt(data: ShopListData, callbacks: ShopCallbacks, onActions: (GroceryItem) -> Unit) {
    val left = data.list.items.count { !it.checked }
    ReceiptList(
        header = {
            Text(
                text = data.list.title,
                modifier = Modifier.semantics { heading() },
                role = TextRole.TitleLarge
            )
            Text(
                text = itemCountLabel(data.list),
                role = TextRole.BodySmall,
                colorRole = Role.OnSurfaceVariant
            )
        }
    ) {
        receiptEntries(data.list.items).forEach { entry ->
            key(entry.key) {
                Box(modifier = Modifier.slideOnMove()) {
                    when (entry) {
                        is ReceiptEntry.Tab -> ReceiptAisleHeader(aisle = entry.aisle, label = entry.label)

                        is ReceiptEntry.Line -> ShopItemRow(
                            data = data,
                            item = entry.item,
                            isLast = left == 1 && !entry.item.checked,
                            onToggle = { callbacks.toggleItem(entry.item) },
                            onActions = { onActions(entry.item) }
                        )
                    }
                }
            }
        }
        ShareCopyRow(callbacks.share, callbacks.copy)
    }
}

@Composable
private fun ShopItemRow(
    data: ShopListData,
    item: GroceryItem,
    isLast: Boolean,
    onToggle: () -> Unit,
    onActions: () -> Unit
) {
    val estimate = data.estimate?.items?.firstOrNull { it.itemId == item.id }?.estimate ?: item.estimate
    ReceiptRow(
        name = item.name,
        quantity = formatQuantity(item.quantity, item.unit),
        price = estimate?.takeIf { it.basis != PriceEstimateBasis.NONE }?.let { formatMoney(it.cents) },
        note = itemNote(estimate, pending = item.id in data.pendingItemIds),
        checked = item.checked,
        isLastItem = isLast,
        onCheckedChange = onToggle,
        action = ReceiptRowAction(FuelstrideSymbols.MoreVert, "Actions for ${item.name}", onActions)
    )
}

private fun itemNote(estimate: PriceEstimate?, pending: Boolean): String? {
    val parts = listOfNotNull(
        estimate?.let { estimateBasisLabel(it) },
        "waiting to sync".takeIf { pending }
    )
    return parts.joinToString(" · ").ifEmpty { null }
}

/** Share and Copy, as quiet actions at the end of the receipt. */
@Composable
private fun ShareCopyRow(onShare: () -> Unit, onCopy: () -> Unit) {
    FlowRow(
        modifier = Modifier.fillMaxWidth().padding(top = 12.dp),
        horizontalArrangement = Arrangement.Center
    ) {
        Button(
            text = "Share list",
            onClick = onShare,
            style = ButtonStyle.Text,
            symbol = FuelstrideSymbols.Share,
            role = Role.OnSurface
        )
        Button(
            text = "Copy list",
            onClick = onCopy,
            style = ButtonStyle.Text,
            symbol = FuelstrideSymbols.ContentCopy,
            role = Role.OnSurface
        )
    }
}

@Composable
private fun ItemActionsSheet(
    item: GroceryItem,
    retailer: Retailer?,
    onDismiss: () -> Unit,
    onSearch: (Retailer) -> Unit,
    onAlreadyHaveIt: () -> Unit
) {
    Sheet(visible = true, onDismissRequest = onDismiss, title = item.name) {
        Text(
            text = formatQuantity(item.quantity, item.unit),
            role = TextRole.BodyMedium,
            colorRole = Role.OnSurfaceVariant
        )
        val url = searchUrl(retailer, item.name)
        if (retailer != null && url != null) {
            Button(
                text = "Search at ${retailerDisplayName(retailer)}",
                onClick = { onSearch(retailer) },
                modifier = Modifier.fillMaxWidth().padding(top = 16.dp),
                symbol = FuelstrideSymbols.Search,
                role = Role.TertiaryContainer
            )
        } else {
            Text(
                text = if (retailer == null) {
                    "Choose a retailer above to search for this item online."
                } else {
                    "${retailerDisplayName(retailer)} has no online search page."
                },
                modifier = Modifier.padding(top = 12.dp),
                role = TextRole.BodySmall,
                colorRole = Role.OnSurfaceVariant
            )
        }
        Button(
            text = "I already have it",
            onClick = onAlreadyHaveIt,
            modifier = Modifier.fillMaxWidth().padding(top = 8.dp),
            style = ButtonStyle.Tonal,
            symbol = FuelstrideSymbols.Checklist
        )
        Button(
            text = "Close",
            onClick = onDismiss,
            modifier = Modifier.fillMaxWidth().padding(top = 4.dp),
            style = ButtonStyle.Text
        )
    }
}

/** The base of the pushed Shop screens: paper or ink, back button and a heavy title. */
@Composable
internal fun ShopSubScreen(
    title: String,
    onBack: () -> Unit,
    modifier: Modifier = Modifier,
    content: @Composable () -> Unit
) {
    val chrome = chromeInsets()
    ShopEnergy {
        Screen(modifier = modifier) {
            Column(modifier = Modifier.fillMaxSize().energyGlow()) {
                Row(
                    modifier = Modifier
                        .fillMaxWidth()
                        .padding(top = chrome.top)
                        .heightIn(min = 64.dp)
                        .padding(start = 8.dp, end = 20.dp),
                    verticalAlignment = Alignment.CenterVertically
                ) {
                    IconButton(
                        symbol = FuelstrideSymbols.ArrowBack,
                        contentDescription = "Back",
                        onClick = onBack
                    )
                    Text(
                        text = title,
                        modifier = Modifier.weight(1f).padding(start = 4.dp).semantics { heading() },
                        role = TextRole.HeadlineMedium
                    )
                }
                Box(modifier = Modifier.weight(1f).fillMaxWidth()) {
                    content()
                }
            }
        }
    }
}

/** A shared loading view for the pushed Shop screens: a receipt still being printed. */
@Composable
internal fun ShopSubLoading(message: String) {
    val chrome = chromeInsets()
    Column(
        modifier = Modifier
            .fillMaxSize()
            .padding(bottom = chrome.bottom)
            .padding(horizontal = 20.dp, vertical = 16.dp)
    ) {
        ReceiptList {
            Text(text = message, role = TextRole.TitleMedium)
            repeat(LOADING_ROWS) {
                Skeleton(modifier = Modifier.padding(vertical = 10.dp).fillMaxWidth().height(24.dp))
            }
        }
    }
}

/** The toast a pushed Shop screen shows over its content. */
@Composable
internal fun ShopToastOverlay(message: String?, modifier: Modifier = Modifier) {
    if (message != null) {
        Toast(message = message, modifier = modifier)
    }
}
