@file:Suppress("TooManyFunctions", "LongParameterList")

package nz.fuelstride.app.feature.shop

import androidx.activity.compose.BackHandler
import androidx.compose.foundation.horizontalScroll
import androidx.compose.foundation.layout.Arrangement
import androidx.compose.foundation.layout.Box
import androidx.compose.foundation.layout.Column
import androidx.compose.foundation.layout.PaddingValues
import androidx.compose.foundation.layout.Row
import androidx.compose.foundation.layout.fillMaxSize
import androidx.compose.foundation.layout.fillMaxWidth
import androidx.compose.foundation.layout.height
import androidx.compose.foundation.layout.heightIn
import androidx.compose.foundation.layout.padding
import androidx.compose.foundation.layout.size
import androidx.compose.foundation.lazy.LazyColumn
import androidx.compose.foundation.rememberScrollState
import androidx.compose.material3.Checkbox
import androidx.compose.runtime.Composable
import androidx.compose.runtime.getValue
import androidx.compose.runtime.mutableStateOf
import androidx.compose.runtime.remember
import androidx.compose.runtime.saveable.rememberSaveable
import androidx.compose.runtime.setValue
import androidx.compose.ui.Alignment
import androidx.compose.ui.Modifier
import androidx.compose.ui.platform.LocalContext
import androidx.compose.ui.semantics.heading
import androidx.compose.ui.semantics.semantics
import androidx.compose.ui.unit.dp
import androidx.lifecycle.compose.collectAsStateWithLifecycle
import androidx.lifecycle.viewmodel.compose.viewModel
import androidx.lifecycle.viewmodel.initializer
import androidx.lifecycle.viewmodel.viewModelFactory
import androidx.navigation.NavGraphBuilder
import androidx.navigation.compose.composable
import nz.fuelstride.app.AppDependencies
import nz.fuelstride.app.FuelstrideApplication
import nz.fuelstride.app.navigation.TopLevelDestination
import nz.fuelstride.core.formatMoney
import nz.fuelstride.core.model.GroceryItem
import nz.fuelstride.core.model.GroceryList
import nz.fuelstride.core.model.GroceryListEstimateResponse
import nz.fuelstride.core.model.Retailer
import nz.fuelstride.core.repository.LoadErrorKind
import nz.fuelstride.design.Banner
import nz.fuelstride.design.Button
import nz.fuelstride.design.ButtonStyle
import nz.fuelstride.design.Card
import nz.fuelstride.design.Chip
import nz.fuelstride.design.Divider
import nz.fuelstride.design.EmptyState
import nz.fuelstride.design.ErrorState
import nz.fuelstride.design.FuelstrideSymbols
import nz.fuelstride.design.Icon
import nz.fuelstride.design.IconButton
import nz.fuelstride.design.ListGroup
import nz.fuelstride.design.Picker
import nz.fuelstride.design.Role
import nz.fuelstride.design.Screen
import nz.fuelstride.design.Sheet
import nz.fuelstride.design.Skeleton
import nz.fuelstride.design.SurfaceLevel
import nz.fuelstride.design.Text
import nz.fuelstride.design.TextRole
import nz.fuelstride.design.Toast
import nz.fuelstride.design.chromeInsets

/** The Shop tab's navigation graph: the list, pantry, price book and receipt scan. */
fun NavGraphBuilder.shopGraph() {
    composable(TopLevelDestination.Shop.route) {
        ShopFlow()
    }
}

private enum class ShopDestination {
    LIST,
    PANTRY,
    PRICE_BOOK,
    RECEIPT
}

@Composable
private fun ShopFlow() {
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
            onDone = { goBack() }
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

/** The stateless Shop tab, used by the app and the screenshot tests. */
@Composable
fun ShopContent(state: ShopListState, callbacks: ShopCallbacks, modifier: Modifier = Modifier) {
    val chrome = chromeInsets()
    Screen(modifier = modifier) {
        Column(modifier = Modifier.fillMaxSize()) {
            Row(
                modifier = Modifier
                    .fillMaxWidth()
                    .padding(top = chrome.top)
                    .horizontalScroll(rememberScrollState())
                    .padding(horizontal = 16.dp, vertical = 8.dp),
                horizontalArrangement = Arrangement.spacedBy(8.dp)
            ) {
                Chip(label = "Pantry", onClick = callbacks.openPantry, symbol = FuelstrideSymbols.Checklist)
                Chip(label = "Price book", onClick = callbacks.openPriceBook, symbol = FuelstrideSymbols.ReceiptLong)
                Chip(label = "Scan receipt", onClick = callbacks.scanReceipt, symbol = FuelstrideSymbols.Camera)
            }
            Box(modifier = Modifier.weight(1f)) {
                when (state) {
                    ShopListState.Loading -> ShopLoading()
                    ShopListState.Empty -> ShopEmpty()
                    is ShopListState.Error -> ShopError(state, callbacks.retry)
                    is ShopListState.Content -> ShopListBody(state.data, callbacks)
                }
            }
        }
    }
}

@Composable
private fun ShopLoading() {
    val chrome = chromeInsets()
    Column(
        modifier = Modifier
            .fillMaxSize()
            .padding(bottom = chrome.bottom)
            .padding(16.dp),
        verticalArrangement = Arrangement.spacedBy(12.dp)
    ) {
        Text("Loading your shop list…", role = TextRole.TitleMedium)
        Skeleton(modifier = Modifier.fillMaxWidth().height(96.dp))
        Skeleton(modifier = Modifier.fillMaxWidth().height(48.dp))
        Skeleton(modifier = Modifier.fillMaxWidth().height(48.dp))
        Skeleton(modifier = Modifier.fillMaxWidth().height(48.dp))
    }
}

@Composable
private fun ShopEmpty() {
    val chrome = chromeInsets()
    EmptyState(
        title = "No shopping list yet",
        message = "Add the week from Fuel and your list will appear here.",
        symbol = FuelstrideSymbols.ShoppingBasket,
        modifier = Modifier.padding(bottom = chrome.bottom)
    )
}

@Composable
private fun ShopError(state: ShopListState.Error, onRetry: () -> Unit) {
    val chrome = chromeInsets()
    val message = when (state.kind) {
        LoadErrorKind.OFFLINE -> "You're offline and there is no saved list yet. Connect to load your list."
        LoadErrorKind.API -> state.message ?: "Something went wrong loading your list."
    }
    ErrorState(
        title = "Couldn't load your list",
        message = message,
        onRetry = onRetry,
        modifier = Modifier
            .padding(top = 24.dp, bottom = chrome.bottom)
    )
}

@Composable
@Suppress("LongMethod")
private fun ShopListBody(data: ShopListData, callbacks: ShopCallbacks) {
    val chrome = chromeInsets()
    var selectedId by rememberSaveable { mutableStateOf<String?>(null) }
    val selected = data.list.items.firstOrNull { it.id == selectedId }
    Box(modifier = Modifier.fillMaxSize()) {
        LazyColumn(
            modifier = Modifier.fillMaxSize(),
            contentPadding = PaddingValues(
                start = 16.dp,
                end = 16.dp,
                top = 4.dp,
                bottom = chrome.bottom + 32.dp
            ),
            verticalArrangement = Arrangement.spacedBy(12.dp)
        ) {
            if (data.pendingSyncCount > 0) {
                item {
                    Banner(
                        title = pendingTitle(data.pendingSyncCount),
                        message = "They're saved on this phone and will sync when you're back online.",
                        symbol = FuelstrideSymbols.CloudOff,
                        actionLabel = "Sync now",
                        onAction = callbacks.syncNow
                    )
                }
            } else if (data.isStale) {
                item {
                    Banner(
                        title = "Showing your saved list",
                        message = "It may be out of date. We'll refresh it when you're online.",
                        symbol = FuelstrideSymbols.CloudOff
                    )
                }
            }
            item { ListHeader(data, callbacks) }
            item { EstimateCard(data.estimate) }
            groupByAisle(data.list.items).forEach { (aisle, items) ->
                item {
                    Text(
                        text = aisleLabel(aisle),
                        modifier = Modifier
                            .padding(top = 4.dp)
                            .semantics { heading() },
                        role = TextRole.TitleMedium
                    )
                }
                item {
                    ListGroup {
                        items.forEachIndexed { index, item ->
                            ShopItemRow(
                                item = item,
                                estimate = data.estimate?.items?.firstOrNull { it.itemId == item.id }?.estimate
                                    ?: item.estimate,
                                pending = item.id in data.pendingItemIds,
                                onToggle = { callbacks.toggleItem(item) },
                                onActions = { selectedId = item.id }
                            )
                            if (index != items.lastIndex) Divider()
                        }
                    }
                }
            }
            item { ShareCopyRow(callbacks.share, callbacks.copy) }
        }
        if (data.notice != null) {
            Toast(
                message = data.notice,
                modifier = Modifier
                    .align(Alignment.BottomCenter)
                    .padding(start = 16.dp, end = 16.dp, bottom = chrome.bottom + 16.dp)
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

@Composable
private fun ListHeader(data: ShopListData, callbacks: ShopCallbacks) {
    Card {
        Text(
            text = data.list.title,
            role = TextRole.TitleLarge,
            modifier = Modifier.semantics { heading() }
        )
        Text(
            text = itemCountLabel(data.list),
            modifier = Modifier.padding(top = 4.dp),
            role = TextRole.BodySmall,
            colorRole = Role.OnSurfaceVariant
        )
        val options = data.retailerOptions
        val selectedIndex = data.list.retailer?.let { retailer ->
            options.indexOf(retailer).takeIf { it >= 0 }?.plus(1)
        } ?: 0
        Picker(
            options = listOf("Choose a retailer") + options.map { retailerDisplayName(it) },
            selectedIndex = selectedIndex,
            onSelect = { index ->
                if (index > 0) callbacks.selectRetailer(options[index - 1])
            },
            label = "Retailer",
            modifier = Modifier.padding(top = 12.dp)
        )
    }
}

private fun itemCountLabel(list: GroceryList): String {
    val total = list.items.size
    val checked = list.items.count { it.checked }
    return if (total == 1) "1 item · $checked ticked off" else "$total items · $checked ticked off"
}

@Composable
private fun EstimateCard(estimate: GroceryListEstimateResponse?) {
    Card {
        Text(text = "Estimated total", role = TextRole.LabelLarge, colorRole = Role.OnSurfaceVariant)
        if (estimate == null) {
            Text(
                text = "No estimate yet",
                modifier = Modifier.padding(top = 4.dp),
                role = TextRole.TitleLarge
            )
            Text(
                text = "Add prices in your price book and we'll estimate the list.",
                modifier = Modifier.padding(top = 4.dp),
                role = TextRole.BodySmall,
                colorRole = Role.OnSurfaceVariant
            )
        } else {
            Text(
                text = formatMoney(estimate.totalCents),
                modifier = Modifier.padding(top = 2.dp),
                role = TextRole.HeadlineSmall,
                tabularNumbers = true
            )
            Text(
                text = estimateTotalLabel(estimate.items.map { it.estimate }),
                modifier = Modifier.padding(top = 2.dp),
                role = TextRole.BodySmall,
                colorRole = Role.OnSurfaceVariant
            )
        }
    }
}

@Composable
private fun ShopItemRow(
    item: GroceryItem,
    estimate: nz.fuelstride.core.model.PriceEstimate?,
    pending: Boolean,
    onToggle: () -> Unit,
    onActions: () -> Unit
) {
    Row(
        modifier = Modifier
            .fillMaxWidth()
            .heightIn(min = 56.dp)
            .padding(start = 4.dp, end = 4.dp, top = 4.dp, bottom = 4.dp),
        verticalAlignment = Alignment.CenterVertically
    ) {
        Box(modifier = Modifier.size(48.dp), contentAlignment = Alignment.Center) {
            Checkbox(checked = item.checked, onCheckedChange = { onToggle() })
        }
        Column(modifier = Modifier.weight(1f).padding(vertical = 6.dp)) {
            Text(
                text = item.name,
                role = TextRole.BodyLarge,
                colorRole = if (item.checked) Role.OnSurfaceVariant else Role.OnSurface
            )
            Text(
                text = itemSupportingText(item, estimate, pending),
                role = TextRole.BodySmall,
                colorRole = Role.OnSurfaceVariant
            )
        }
        IconButton(
            symbol = FuelstrideSymbols.MoreVert,
            contentDescription = "Actions for ${item.name}",
            onClick = onActions
        )
    }
}

private fun itemSupportingText(
    item: GroceryItem,
    estimate: nz.fuelstride.core.model.PriceEstimate?,
    pending: Boolean
): String {
    val parts = mutableListOf(formatQuantity(item.quantity, item.unit))
    if (estimate != null) {
        parts += "${formatMoney(estimate.cents)} ${estimateBasisLabel(estimate)}"
    }
    if (pending) parts += "waiting to sync"
    return parts.joinToString(" · ")
}

@Composable
private fun ShareCopyRow(onShare: () -> Unit, onCopy: () -> Unit) {
    Row(
        modifier = Modifier.fillMaxWidth().padding(top = 4.dp),
        horizontalArrangement = Arrangement.spacedBy(8.dp)
    ) {
        Button(
            text = "Share list",
            onClick = onShare,
            modifier = Modifier.weight(1f),
            style = ButtonStyle.Tonal,
            symbol = FuelstrideSymbols.Share
        )
        Button(
            text = "Copy list",
            onClick = onCopy,
            modifier = Modifier.weight(1f),
            style = ButtonStyle.Outlined,
            symbol = FuelstrideSymbols.ContentCopy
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
                symbol = FuelstrideSymbols.Search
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

/** The base of the pushed Shop screens: opaque screen, back button and medium title. */
@Composable
internal fun ShopSubScreen(
    title: String,
    onBack: () -> Unit,
    modifier: Modifier = Modifier,
    content: @Composable () -> Unit
) {
    val chrome = chromeInsets()
    Screen(modifier = modifier) {
        Column(modifier = Modifier.fillMaxSize()) {
            Row(
                modifier = Modifier
                    .fillMaxWidth()
                    .padding(top = chrome.top)
                    .heightIn(min = 56.dp)
                    .padding(horizontal = 4.dp),
                verticalAlignment = Alignment.CenterVertically
            ) {
                IconButton(
                    symbol = FuelstrideSymbols.ArrowBack,
                    contentDescription = "Back",
                    onClick = onBack
                )
                Text(
                    text = title,
                    modifier = Modifier.weight(1f).semantics { heading() },
                    role = TextRole.TitleLarge
                )
            }
            Box(modifier = Modifier.weight(1f).fillMaxWidth()) {
                content()
            }
        }
    }
}

/** A shared loading view for the pushed Shop screens. */
@Composable
internal fun ShopSubLoading(message: String) {
    val chrome = chromeInsets()
    Column(
        modifier = Modifier
            .fillMaxSize()
            .padding(bottom = chrome.bottom)
            .padding(16.dp),
        verticalArrangement = Arrangement.spacedBy(12.dp)
    ) {
        Text(text = message, role = TextRole.TitleMedium)
        Skeleton(modifier = Modifier.fillMaxWidth().height(96.dp))
        Skeleton(modifier = Modifier.fillMaxWidth().height(48.dp))
        Skeleton(modifier = Modifier.fillMaxWidth().height(48.dp))
    }
}

/** Renders an icon-only accent used on the empty and saved screens. */
@Composable
internal fun ShopAccentIcon(symbol: androidx.compose.ui.graphics.vector.ImageVector, description: String) {
    Box(modifier = Modifier.size(64.dp), contentAlignment = Alignment.Center) {
        Icon(symbol = symbol, contentDescription = description, size = 48.dp, tintRole = Role.Primary)
    }
}

@Composable
internal fun ShopScreenTitle(text: String, modifier: Modifier = Modifier) {
    Text(
        text = text,
        modifier = modifier.semantics { heading() },
        role = TextRole.TitleLarge
    )
}

/** A shared empty-state wrapper used when a screen has its own extra actions. */
@Composable
internal fun ShopToastOverlay(message: String?, modifier: Modifier = Modifier) {
    if (message != null) {
        Toast(message = message, modifier = modifier)
    }
}
