@file:Suppress("LongParameterList")

package nz.fuelstride.app.feature.shop

import androidx.compose.foundation.layout.Arrangement
import androidx.compose.foundation.layout.Box
import androidx.compose.foundation.layout.Column
import androidx.compose.foundation.layout.PaddingValues
import androidx.compose.foundation.layout.fillMaxSize
import androidx.compose.foundation.layout.fillMaxWidth
import androidx.compose.foundation.layout.padding
import androidx.compose.foundation.lazy.LazyColumn
import androidx.compose.runtime.Composable
import androidx.compose.runtime.getValue
import androidx.compose.ui.Alignment
import androidx.compose.ui.Modifier
import androidx.compose.ui.semantics.heading
import androidx.compose.ui.semantics.semantics
import androidx.compose.ui.unit.dp
import androidx.lifecycle.compose.collectAsStateWithLifecycle
import androidx.lifecycle.viewmodel.compose.viewModel
import androidx.lifecycle.viewmodel.initializer
import androidx.lifecycle.viewmodel.viewModelFactory
import nz.fuelstride.core.model.Retailer
import nz.fuelstride.core.repository.LoadErrorKind
import nz.fuelstride.design.Banner
import nz.fuelstride.design.Button
import nz.fuelstride.design.ErrorState
import nz.fuelstride.design.FuelstrideSymbols
import nz.fuelstride.design.Picker
import nz.fuelstride.design.ReceiptList
import nz.fuelstride.design.Role
import nz.fuelstride.design.Switch
import nz.fuelstride.design.Text
import nz.fuelstride.design.TextField
import nz.fuelstride.design.TextRole
import nz.fuelstride.design.chromeInsets

@Composable
internal fun PriceBookRoute(onBack: () -> Unit, onScanReceipt: () -> Unit) {
    val gateway = rememberShopGateway()
    val viewModel: PriceBookViewModel = viewModel(
        factory = viewModelFactory { initializer { PriceBookViewModel(gateway) } }
    )
    val state by viewModel.state.collectAsStateWithLifecycle()
    val callbacks = PriceBookCallbacks(
        back = onBack,
        scanReceipt = onScanReceipt,
        retry = viewModel::retry,
        updateName = viewModel::updateName,
        updateBrand = viewModel::updateBrand,
        updateRetailer = viewModel::updateRetailer,
        updateStoreName = viewModel::updateStoreName,
        updatePackSize = viewModel::updatePackSize,
        updatePackUnit = viewModel::updatePackUnit,
        updatePrice = viewModel::updatePrice,
        updateIsSpecial = viewModel::updateIsSpecial,
        save = viewModel::save,
        dismissNotice = viewModel::dismissNotice
    )
    PriceBookContent(state = state, callbacks = callbacks)
}

/** Callbacks for the Price book screen. */
data class PriceBookCallbacks(
    val back: () -> Unit = {},
    val scanReceipt: () -> Unit = {},
    val retry: () -> Unit = {},
    val updateName: (String) -> Unit = {},
    val updateBrand: (String) -> Unit = {},
    val updateRetailer: (Retailer) -> Unit = {},
    val updateStoreName: (String) -> Unit = {},
    val updatePackSize: (String) -> Unit = {},
    val updatePackUnit: (String) -> Unit = {},
    val updatePrice: (String) -> Unit = {},
    val updateIsSpecial: (Boolean) -> Unit = {},
    val save: () -> Unit = {},
    val dismissNotice: () -> Unit = {}
)

/** The stateless Price book screen, used by the app and the screenshot tests. */
@Composable
fun PriceBookContent(state: PriceBookState, callbacks: PriceBookCallbacks, modifier: Modifier = Modifier) {
    val chrome = chromeInsets()
    ShopSubScreen(title = "Price book", onBack = callbacks.back, modifier = modifier) {
        Box(modifier = Modifier.fillMaxSize()) {
            when (state) {
                PriceBookState.Loading -> ShopSubLoading("Loading retailers…")
                is PriceBookState.Error -> PriceBookError(state, callbacks.retry)
                is PriceBookState.Content -> PriceBookForm(state, callbacks)
            }
            ShopToastOverlay(
                message = (state as? PriceBookState.Content)?.notice,
                modifier = Modifier
                    .align(Alignment.BottomCenter)
                    .padding(start = 16.dp, end = 16.dp, bottom = chrome.bottom + 16.dp)
            )
        }
    }
}

@Composable
private fun PriceBookError(state: PriceBookState.Error, onRetry: () -> Unit) {
    val chrome = chromeInsets()
    val message = when (state.kind) {
        LoadErrorKind.OFFLINE -> state.message ?: "You're offline. Connect to open your price book."
        LoadErrorKind.API -> state.message ?: "Something went wrong loading your price book."
    }
    ErrorState(
        title = "Couldn't open your price book",
        message = message,
        onRetry = onRetry,
        modifier = Modifier.padding(top = 24.dp, bottom = chrome.bottom)
    )
}

@Composable
private fun PriceBookForm(state: PriceBookState.Content, callbacks: PriceBookCallbacks) {
    val chrome = chromeInsets()
    LazyColumn(
        modifier = Modifier.fillMaxSize(),
        contentPadding = PaddingValues(
            start = 20.dp,
            end = 20.dp,
            top = 8.dp,
            bottom = chrome.bottom + 32.dp
        ),
        verticalArrangement = Arrangement.spacedBy(12.dp)
    ) {
        item {
            Banner(
                title = "Scan a receipt",
                message = "Photograph a receipt and check its lines before saving them as prices.",
                symbol = FuelstrideSymbols.ReceiptLong,
                role = Role.SurfaceContainerHigh,
                actionLabel = "Scan receipt",
                onAction = callbacks.scanReceipt
            )
        }
        item {
            ReceiptList {
                Text(
                    text = "Add a price by hand",
                    modifier = Modifier.semantics { heading() },
                    role = TextRole.TitleLarge
                )
                Text(
                    text = "Prices you add are used for your own estimates.",
                    modifier = Modifier.padding(top = 2.dp),
                    role = TextRole.BodySmall,
                    colorRole = Role.OnSurfaceVariant
                )
                PriceFormFields(state, callbacks, modifier = Modifier.padding(top = 12.dp))
            }
        }
    }
}

@Composable
@Suppress("LongMethod")
private fun PriceFormFields(
    state: PriceBookState.Content,
    callbacks: PriceBookCallbacks,
    modifier: Modifier = Modifier
) {
    val form = state.form
    Column(modifier = modifier, verticalArrangement = Arrangement.spacedBy(8.dp)) {
        TextField(
            value = form.name,
            onValueChange = callbacks.updateName,
            label = "Item name",
            placeholder = "Rolled oats",
            enabled = !state.isSaving
        )
        TextField(
            value = form.brand,
            onValueChange = callbacks.updateBrand,
            label = "Brand (optional)",
            enabled = !state.isSaving
        )
        val retailerIndex = state.retailers.indexOf(form.retailer).coerceAtLeast(0)
        Picker(
            options = state.retailers.map { retailerDisplayName(it) },
            selectedIndex = retailerIndex,
            onSelect = { index -> callbacks.updateRetailer(state.retailers[index]) },
            label = "Retailer",
            enabled = !state.isSaving
        )
        TextField(
            value = form.storeName,
            onValueChange = callbacks.updateStoreName,
            label = "Store (optional)",
            enabled = !state.isSaving
        )
        TextField(
            value = form.packSize,
            onValueChange = callbacks.updatePackSize,
            label = "Pack size",
            placeholder = "500",
            enabled = !state.isSaving
        )
        TextField(
            value = form.packUnit,
            onValueChange = callbacks.updatePackUnit,
            label = "Pack unit",
            placeholder = "g",
            supportingText = "g, kg, ml, L or each",
            enabled = !state.isSaving
        )
        TextField(
            value = form.price,
            onValueChange = callbacks.updatePrice,
            label = "Price",
            placeholder = "5.49",
            supportingText = "NZ dollars, including GST",
            errorMessage = if (state.error != null) state.error else null,
            enabled = !state.isSaving
        )
        val preview = priceUnitPreview(form)
        if (preview != null) {
            Text(
                text = "Unit price: $preview",
                role = TextRole.LabelLarge,
                colorRole = Role.OnSurfaceVariant
            )
        }
        Switch(
            checked = form.isSpecial,
            onCheckedChange = callbacks.updateIsSpecial,
            label = "On special",
            supportingText = "Show this price as a special offer",
            enabled = !state.isSaving
        )
        Button(
            text = if (state.isSaving) "Saving…" else "Save price",
            onClick = callbacks.save,
            modifier = Modifier.fillMaxWidth().padding(top = 4.dp),
            enabled = !state.isSaving,
            symbol = FuelstrideSymbols.CheckCircle,
            role = Role.TertiaryContainer
        )
    }
}
