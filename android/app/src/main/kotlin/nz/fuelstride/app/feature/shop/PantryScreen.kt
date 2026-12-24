@file:Suppress("LongParameterList")

package nz.fuelstride.app.feature.shop

import androidx.compose.foundation.layout.Arrangement
import androidx.compose.foundation.layout.Box
import androidx.compose.foundation.layout.Column
import androidx.compose.foundation.layout.PaddingValues
import androidx.compose.foundation.layout.Row
import androidx.compose.foundation.layout.fillMaxSize
import androidx.compose.foundation.layout.fillMaxWidth
import androidx.compose.foundation.layout.padding
import androidx.compose.foundation.lazy.LazyColumn
import androidx.compose.runtime.Composable
import androidx.compose.runtime.getValue
import androidx.compose.runtime.key
import androidx.compose.ui.Alignment
import androidx.compose.ui.Modifier
import androidx.compose.ui.semantics.heading
import androidx.compose.ui.semantics.semantics
import androidx.compose.ui.unit.dp
import androidx.lifecycle.compose.collectAsStateWithLifecycle
import androidx.lifecycle.viewmodel.compose.viewModel
import androidx.lifecycle.viewmodel.initializer
import androidx.lifecycle.viewmodel.viewModelFactory
import nz.fuelstride.core.formatDate
import nz.fuelstride.core.model.PantryItem
import nz.fuelstride.core.model.QuantityUnit
import nz.fuelstride.core.repository.LoadErrorKind
import nz.fuelstride.design.Banner
import nz.fuelstride.design.Button
import nz.fuelstride.design.ButtonStyle
import nz.fuelstride.design.EmptyState
import nz.fuelstride.design.ErrorState
import nz.fuelstride.design.Fab
import nz.fuelstride.design.FuelstrideSymbols
import nz.fuelstride.design.Picker
import nz.fuelstride.design.ReceiptList
import nz.fuelstride.design.ReceiptRow
import nz.fuelstride.design.ReceiptRowAction
import nz.fuelstride.design.Role
import nz.fuelstride.design.Sheet
import nz.fuelstride.design.Text
import nz.fuelstride.design.TextField
import nz.fuelstride.design.TextRole
import nz.fuelstride.design.Toast
import nz.fuelstride.design.chromeInsets

@Composable
internal fun PantryRoute(onBack: () -> Unit) {
    val gateway = rememberShopGateway()
    val viewModel: PantryViewModel = viewModel(
        factory = viewModelFactory { initializer { PantryViewModel(gateway) } }
    )
    val state by viewModel.state.collectAsStateWithLifecycle()
    val callbacks = PantryCallbacks(
        back = onBack,
        retry = viewModel::retry,
        add = viewModel::openAdd,
        edit = viewModel::openEdit,
        delete = viewModel::delete,
        updateName = viewModel::updateName,
        updateQuantity = viewModel::updateQuantity,
        updateUnit = viewModel::updateUnit,
        saveEditor = viewModel::saveEditor,
        dismissEditor = viewModel::dismissEditor,
        dismissNotice = viewModel::dismissNotice
    )
    PantryContent(state = state, callbacks = callbacks)
}

/** Callbacks for the Pantry screen. */
data class PantryCallbacks(
    val back: () -> Unit = {},
    val retry: () -> Unit = {},
    val add: () -> Unit = {},
    val edit: (PantryItem) -> Unit = {},
    val delete: (PantryItem) -> Unit = {},
    val updateName: (String) -> Unit = {},
    val updateQuantity: (String) -> Unit = {},
    val updateUnit: (QuantityUnit) -> Unit = {},
    val saveEditor: () -> Unit = {},
    val dismissEditor: () -> Unit = {},
    val dismissNotice: () -> Unit = {}
)

/** The stateless Pantry screen, used by the app and the screenshot tests. */
@Composable
fun PantryContent(state: PantryUiState, callbacks: PantryCallbacks, modifier: Modifier = Modifier) {
    val chrome = chromeInsets()
    ShopSubScreen(title = "Pantry", onBack = callbacks.back, modifier = modifier) {
        Box(modifier = Modifier.fillMaxSize()) {
            when (val list = state.list) {
                PantryListState.Loading -> ShopSubLoading("Loading your pantry…")

                PantryListState.Empty -> EmptyState(
                    title = "Your pantry is empty",
                    message = "Add what you already have so your shopping lists skip it.",
                    actionLabel = "Add an item",
                    onAction = callbacks.add,
                    modifier = Modifier.padding(bottom = chrome.bottom)
                )

                is PantryListState.Error -> PantryError(list, callbacks.retry)

                is PantryListState.Content -> PantryList(list, callbacks)
            }
            ShopToastOverlay(
                message = state.notice,
                modifier = Modifier
                    .align(Alignment.BottomCenter)
                    .padding(start = 16.dp, end = 16.dp, bottom = chrome.bottom + 16.dp)
            )
        }
    }
    if (state.editor != null) {
        PantryEditorSheet(state.editor, callbacks)
    }
}

@Composable
private fun PantryError(state: PantryListState.Error, onRetry: () -> Unit) {
    val chrome = chromeInsets()
    val message = when (state.kind) {
        LoadErrorKind.OFFLINE -> "You're offline and there is no saved pantry yet. Connect to load it."
        LoadErrorKind.API -> state.message ?: "Something went wrong loading your pantry."
    }
    ErrorState(
        title = "Couldn't load your pantry",
        message = message,
        onRetry = onRetry,
        modifier = Modifier.padding(top = 24.dp, bottom = chrome.bottom)
    )
}

@Composable
private fun PantryList(state: PantryListState.Content, callbacks: PantryCallbacks) {
    val chrome = chromeInsets()
    Box(modifier = Modifier.fillMaxSize()) {
        LazyColumn(
            modifier = Modifier.fillMaxSize(),
            contentPadding = PaddingValues(
                start = 20.dp,
                end = 20.dp,
                top = 8.dp,
                bottom = chrome.bottom + 96.dp
            ),
            verticalArrangement = Arrangement.spacedBy(12.dp)
        ) {
            if (state.pendingSyncCount > 0) {
                item {
                    Banner(
                        title = if (state.pendingSyncCount == 1) {
                            "1 change waiting to sync"
                        } else {
                            "${state.pendingSyncCount} changes waiting to sync"
                        },
                        message = "They're saved on this phone and will sync when you're online.",
                        symbol = FuelstrideSymbols.CloudOff,
                        role = Role.SurfaceContainerHigh
                    )
                }
            } else if (state.refreshFailed) {
                item {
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
            item { PantryReceipt(state.items, callbacks) }
        }
        Fab(
            symbol = FuelstrideSymbols.Add,
            contentDescription = "Add pantry item",
            onClick = callbacks.add,
            modifier = Modifier
                .align(Alignment.BottomEnd)
                .padding(start = 16.dp, end = 16.dp, top = 16.dp, bottom = chrome.bottom + 16.dp),
            extendedText = "Add item",
            role = Role.TertiaryContainer
        )
    }
}

@Composable
private fun PantryReceipt(items: List<PantryItem>, callbacks: PantryCallbacks) {
    ReceiptList(
        header = {
            Text(
                text = if (items.size == 1) "1 item at home" else "${items.size} items at home",
                modifier = Modifier.padding(bottom = 8.dp).semantics { heading() },
                role = TextRole.TitleLarge
            )
        }
    ) {
        items.forEach { item ->
            key(item.id) {
                val pending = item.id.startsWith(PENDING_PANTRY_ID_PREFIX)
                ReceiptRow(
                    name = item.name,
                    quantity = formatQuantity(item.quantity, item.unit),
                    note = pantryNote(item, pending),
                    tickable = false,
                    onClick = if (pending) null else ({ callbacks.edit(item) }),
                    action = ReceiptRowAction(
                        symbol = FuelstrideSymbols.Delete,
                        contentDescription = "Remove ${item.name}",
                        onClick = { callbacks.delete(item) },
                        enabled = !pending
                    )
                )
            }
        }
    }
}

@Suppress("SwallowedException")
private fun pantryNote(item: PantryItem, pending: Boolean): String? {
    val expiry = item.expiresOn?.let { date ->
        try {
            "Best before ${formatDate(date)}"
        } catch (e: IllegalArgumentException) {
            null
        }
    }
    return listOfNotNull(expiry, "Waiting to sync".takeIf { pending }).joinToString(" · ").ifEmpty { null }
}

@Composable
private fun PantryEditorSheet(editor: PantryEditorState?, callbacks: PantryCallbacks) {
    if (editor == null) return
    Sheet(
        visible = true,
        onDismissRequest = callbacks.dismissEditor,
        title = if (editor.isNew) "Add pantry item" else "Edit pantry item"
    ) {
        TextField(
            value = editor.name,
            onValueChange = callbacks.updateName,
            label = "Name",
            placeholder = "Rolled oats"
        )
        TextField(
            value = editor.quantity,
            onValueChange = callbacks.updateQuantity,
            label = "Quantity",
            modifier = Modifier.padding(top = 8.dp)
        )
        Picker(
            options = QuantityUnit.entries.map { unitLabel(it) },
            selectedIndex = editor.unit.ordinal,
            onSelect = { index -> callbacks.updateUnit(QuantityUnit.entries[index]) },
            label = "Unit",
            modifier = Modifier.padding(top = 8.dp)
        )
        if (editor.error != null) {
            Text(
                text = editor.error,
                modifier = Modifier.padding(top = 8.dp),
                role = TextRole.BodySmall,
                colorRole = Role.Error
            )
        }
        Row(
            modifier = Modifier.fillMaxWidth().padding(top = 16.dp),
            horizontalArrangement = Arrangement.spacedBy(8.dp, Alignment.End)
        ) {
            Button(text = "Cancel", onClick = callbacks.dismissEditor, style = ButtonStyle.Text)
            Button(
                text = if (editor.isNew) "Add item" else "Save changes",
                onClick = callbacks.saveEditor,
                enabled = !editor.isSaving,
                symbol = FuelstrideSymbols.CheckCircle,
                role = Role.TertiaryContainer
            )
        }
    }
}
