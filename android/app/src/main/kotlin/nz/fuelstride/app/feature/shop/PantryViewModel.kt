package nz.fuelstride.app.feature.shop

import androidx.lifecycle.ViewModel
import androidx.lifecycle.viewModelScope
import kotlinx.coroutines.flow.MutableStateFlow
import kotlinx.coroutines.flow.StateFlow
import kotlinx.coroutines.flow.asStateFlow
import kotlinx.coroutines.launch
import nz.fuelstride.core.model.PantryItem
import nz.fuelstride.core.model.PantryItemCreateBody
import nz.fuelstride.core.model.PantryItemUpdateBody
import nz.fuelstride.core.model.QuantityUnit
import nz.fuelstride.core.network.ApiResult
import nz.fuelstride.core.repository.LoadErrorKind
import nz.fuelstride.core.repository.Loadable

/** The list state of the Pantry screen. */
sealed interface PantryListState {
    data object Loading : PantryListState

    data object Empty : PantryListState

    data class Error(val kind: LoadErrorKind, val message: String? = null) : PantryListState

    data class Content(
        val items: List<PantryItem>,
        val isStale: Boolean,
        val pendingSyncCount: Int,
        val refreshFailed: Boolean = false
    ) : PantryListState
}

/** The add or edit sheet for one pantry item. */
data class PantryEditorState(
    val itemId: String? = null,
    val name: String = "",
    val quantity: String = "1",
    val unit: QuantityUnit = QuantityUnit.G,
    val expiresOn: String? = null,
    val error: String? = null,
    val isSaving: Boolean = false
) {
    val isNew: Boolean get() = itemId == null
}

/** Everything shown on the Pantry screen. */
data class PantryUiState(
    val list: PantryListState = PantryListState.Loading,
    val editor: PantryEditorState? = null,
    val notice: String? = null
)

private const val OFFLINE_PANTRY: String = "Saved offline. It will sync when you're back online."
private const val PENDING_PANTRY_NOTICE: String =
    "Waiting to sync. You can edit or remove this item once it's synced."

/** Prefix for a pantry item added while offline that has not synced yet. */
internal const val PENDING_PANTRY_ID_PREFIX: String = "pending-"

/** The view model for the Pantry screen. */
@Suppress("TooManyFunctions")
class PantryViewModel(private val gateway: ShopGateway) : ViewModel() {
    private val mutableState = MutableStateFlow(PantryUiState())
    val state: StateFlow<PantryUiState> = mutableState.asStateFlow()

    private var pendingCount: Int = 0
    private var localIdCounter: Int = 0
    private var observing = false

    init {
        observePantry()
        viewModelScope.launch {
            gateway.outbox().collect { entries ->
                pendingCount = pantryPendingCount(entries)
                val list = mutableState.value.list
                if (list is PantryListState.Content) {
                    mutableState.value = mutableState.value.copy(
                        list = list.copy(pendingSyncCount = pendingCount)
                    )
                }
            }
        }
    }

    private fun observePantry() {
        if (observing) return
        observing = true
        viewModelScope.launch {
            gateway.pantry().collect { loadable ->
                when (loadable) {
                    Loadable.Loading -> if (mutableState.value.list !is PantryListState.Content) {
                        mutableState.value = mutableState.value.copy(list = PantryListState.Loading)
                    }

                    Loadable.Empty -> mutableState.value = mutableState.value.copy(list = PantryListState.Empty)

                    is Loadable.Error -> {
                        val current = mutableState.value.list
                        if (current is PantryListState.Loading || current is PantryListState.Error) {
                            mutableState.value = mutableState.value.copy(
                                list = PantryListState.Error(loadable.kind, loadable.message)
                            )
                        }
                    }

                    is Loadable.Content -> {
                        val items = loadable.data.items
                        val list = if (items.isEmpty()) {
                            PantryListState.Empty
                        } else {
                            PantryListState.Content(
                                items = items,
                                isStale = loadable.isStale,
                                pendingSyncCount = pendingCount,
                                refreshFailed = loadable.refreshFailed
                            )
                        }
                        mutableState.value = mutableState.value.copy(list = list)
                    }
                }
            }
        }
    }

    /** Reloads the pantry after an error or a failed refresh. */
    fun retry() {
        val list = mutableState.value.list
        val failed = list is PantryListState.Content && list.refreshFailed
        if (list is PantryListState.Error || failed) {
            observing = false
            if (!failed) mutableState.value = mutableState.value.copy(list = PantryListState.Loading)
            observePantry()
        }
    }

    /** Opens the sheet to add a new pantry item. */
    fun openAdd() {
        mutableState.value = mutableState.value.copy(
            editor = PantryEditorState(),
            notice = null
        )
    }

    /** Opens the sheet to edit an existing pantry item. */
    @Suppress("ReturnCount")
    fun openEdit(item: PantryItem) {
        if (item.id.startsWith(PENDING_PANTRY_ID_PREFIX)) {
            mutableState.value = mutableState.value.copy(notice = PENDING_PANTRY_NOTICE)
            return
        }
        mutableState.value = mutableState.value.copy(
            editor = PantryEditorState(
                itemId = item.id,
                name = item.name,
                quantity = formatNumberForInput(item.quantity),
                unit = item.unit,
                expiresOn = item.expiresOn
            ),
            notice = null
        )
    }

    fun dismissEditor() {
        mutableState.value = mutableState.value.copy(editor = null)
    }

    fun updateName(name: String) = updateEditor { it.copy(name = name, error = null) }

    fun updateQuantity(quantity: String) = updateEditor { it.copy(quantity = quantity, error = null) }

    fun updateUnit(unit: QuantityUnit) = updateEditor { it.copy(unit = unit, error = null) }

    private fun updateEditor(transform: (PantryEditorState) -> PantryEditorState) {
        val current = mutableState.value.editor ?: return
        mutableState.value = mutableState.value.copy(editor = transform(current))
    }

    /** Validates and saves the open editor, online or through the outbox. */
    @Suppress("ReturnCount")
    fun saveEditor() {
        val editor = mutableState.value.editor ?: return
        val name = editor.name.trim()
        val quantity = parseQuantity(editor.quantity)
        when {
            name.isEmpty() -> {
                updateEditor { it.copy(error = "Enter a name for the item.") }
                return
            }

            quantity == null -> {
                updateEditor { it.copy(error = "Enter a quantity of zero or more.") }
                return
            }
        }
        updateEditor { it.copy(isSaving = true, error = null) }
        viewModelScope.launch {
            val result = if (editor.itemId == null) {
                gateway.createPantryItem(
                    PantryItemCreateBody(
                        name = name,
                        quantity = quantity,
                        unit = editor.unit,
                        expiresOn = editor.expiresOn
                    )
                )
            } else {
                gateway.updatePantryItem(
                    editor.itemId,
                    PantryItemUpdateBody(
                        name = name,
                        quantity = quantity,
                        unit = editor.unit,
                        expiresOn = editor.expiresOn
                    )
                )
            }
            handleEditorResult(editor, name, quantity, result)
        }
    }

    private fun handleEditorResult(
        editor: PantryEditorState,
        name: String,
        quantity: Double,
        result: ApiResult<PantryItem>
    ) {
        when (result) {
            is ApiResult.Success -> {
                upsertLocal(result.data)
                mutableState.value = mutableState.value.copy(
                    editor = null,
                    notice = if (editor.isNew) "Added $name to your pantry." else "Updated $name."
                )
            }

            is ApiResult.Offline -> {
                localIdCounter += 1
                val item = PantryItem(
                    id = editor.itemId ?: "$PENDING_PANTRY_ID_PREFIX$localIdCounter",
                    userId = "",
                    name = name,
                    quantity = quantity,
                    unit = editor.unit,
                    expiresOn = editor.expiresOn
                )
                upsertLocal(item)
                mutableState.value = mutableState.value.copy(editor = null, notice = OFFLINE_PANTRY)
            }

            is ApiResult.Error -> {
                updateEditor {
                    it.copy(
                        isSaving = false,
                        error = result.message.ifBlank { "Couldn't save that item. Try again." }
                    )
                }
            }
        }
    }

    /** Removes a pantry item, updating the list right away and queueing the delete offline. */
    @Suppress("ReturnCount")
    fun delete(item: PantryItem) {
        if (item.id.startsWith(PENDING_PANTRY_ID_PREFIX)) {
            mutableState.value = mutableState.value.copy(notice = PENDING_PANTRY_NOTICE)
            return
        }
        removeLocal(item.id)
        viewModelScope.launch {
            when (val result = gateway.deletePantryItem(item.id)) {
                is ApiResult.Success -> {
                    mutableState.value = mutableState.value.copy(notice = "Removed ${item.name}.")
                }

                is ApiResult.Offline -> {
                    mutableState.value = mutableState.value.copy(notice = OFFLINE_PANTRY, editor = null)
                }

                is ApiResult.Error -> {
                    restore(item)
                    mutableState.value = mutableState.value.copy(
                        notice = result.message.ifBlank { "Couldn't remove that item. Try again." }
                    )
                }
            }
        }
    }

    /** Clears the transient notice. */
    fun dismissNotice() {
        mutableState.value = mutableState.value.copy(notice = null)
    }

    private fun upsertLocal(item: PantryItem) {
        val list = mutableState.value.list
        val existing = (list as? PantryListState.Content)?.items.orEmpty()
        val updated = if (existing.any { it.id == item.id }) {
            existing.map { if (it.id == item.id) item else it }
        } else {
            existing + item
        }
        mutableState.value = mutableState.value.copy(
            list = PantryListState.Content(
                items = updated,
                isStale = (list as? PantryListState.Content)?.isStale ?: false,
                pendingSyncCount = pendingCount,
                refreshFailed = (list as? PantryListState.Content)?.refreshFailed ?: false
            )
        )
    }

    private fun removeLocal(itemId: String) {
        val list = mutableState.value.list as? PantryListState.Content ?: return
        val items = list.items.filterNot { it.id == itemId }
        mutableState.value = mutableState.value.copy(
            list = if (items.isEmpty()) {
                PantryListState.Empty
            } else {
                list.copy(items = items)
            }
        )
    }

    private fun restore(item: PantryItem) {
        val list = mutableState.value.list
        val items = when (list) {
            is PantryListState.Content -> list.items + item
            else -> listOf(item)
        }.sortedBy { it.name }
        mutableState.value = mutableState.value.copy(
            list = PantryListState.Content(
                items = items,
                isStale = (list as? PantryListState.Content)?.isStale ?: false,
                pendingSyncCount = pendingCount,
                refreshFailed = (list as? PantryListState.Content)?.refreshFailed ?: false
            )
        )
    }
}

/** Formats a quantity for a text field: whole numbers without a trailing `.0`. */
fun formatNumberForInput(quantity: Double): String =
    java.math.BigDecimal.valueOf(quantity).stripTrailingZeros().toPlainString()
