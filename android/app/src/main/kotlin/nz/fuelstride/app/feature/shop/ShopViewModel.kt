package nz.fuelstride.app.feature.shop

import androidx.lifecycle.ViewModel
import androidx.lifecycle.viewModelScope
import kotlinx.coroutines.Job
import kotlinx.coroutines.coroutineScope
import kotlinx.coroutines.flow.MutableStateFlow
import kotlinx.coroutines.flow.StateFlow
import kotlinx.coroutines.flow.asStateFlow
import kotlinx.coroutines.launch
import nz.fuelstride.core.local.OutboxEntry
import nz.fuelstride.core.model.GroceryItem
import nz.fuelstride.core.model.GroceryList
import nz.fuelstride.core.model.GroceryListEstimateResponse
import nz.fuelstride.core.model.PantryItemCreateBody
import nz.fuelstride.core.model.Retailer
import nz.fuelstride.core.network.ApiResult
import nz.fuelstride.core.repository.LoadErrorKind
import nz.fuelstride.core.repository.Loadable

/** The state of the Shop tab: the current list, its estimate and anything waiting to sync. */
sealed interface ShopListState {
    data object Loading : ShopListState

    data object Empty : ShopListState

    data class Error(val kind: LoadErrorKind, val message: String? = null) : ShopListState

    data class Content(val data: ShopListData) : ShopListState
}

/** Everything the content state of the Shop tab displays. */
data class ShopListData(
    val list: GroceryList,
    val estimate: GroceryListEstimateResponse?,
    val isStale: Boolean,
    val refreshFailed: Boolean = false,
    val retailers: List<Retailer>,
    val pendingSyncCount: Int,
    val pendingItemIds: Set<String>,
    val notice: String? = null
) {
    /** Retailers shown in the picker: the server's list, or every known retailer offline. */
    val retailerOptions: List<Retailer>
        get() = retailers.ifEmpty { Retailer.entries }
}

private const val OFFLINE_SAVED: String = "Saved offline. It will sync when you're back online."
private const val SYNC_FAILED: String = "Couldn't save that change. Try again."

/** The view model for the Shop tab. */
@Suppress("TooManyFunctions")
class ShopViewModel(private val gateway: ShopGateway) : ViewModel() {
    private val mutableState = MutableStateFlow<ShopListState>(ShopListState.Loading)

    val state: StateFlow<ShopListState> = mutableState.asStateFlow()

    private var listsJob: Job? = null
    private var detailJob: Job? = null
    private var currentListId: String? = null
    private var latestList: GroceryList? = null
    private var latestEstimate: GroceryListEstimateResponse? = null
    private var latestStale: Boolean = false
    private var latestRefreshFailed = false
    private var localOffline: Boolean = false
    private var pendingEntries: List<OutboxEntry> = emptyList()
    private var availableRetailers: List<Retailer> = emptyList()
    private var notice: String? = null

    init {
        viewModelScope.launch {
            gateway.outbox().collect { entries ->
                pendingEntries = entries
                render()
            }
        }
        viewModelScope.launch {
            when (val result = gateway.retailers()) {
                is ApiResult.Success -> {
                    availableRetailers = result.data.items.map { it.id }
                    render()
                }

                is ApiResult.Offline, is ApiResult.Error -> Unit
            }
        }
        startLists()
    }

    private fun startLists() {
        listsJob?.cancel()
        detailJob?.cancel()
        listsJob = viewModelScope.launch {
            gateway.lists().collect { loadable ->
                when (loadable) {
                    Loadable.Loading -> if (latestList == null) emit(ShopListState.Loading)

                    Loadable.Empty -> emit(ShopListState.Empty)

                    is Loadable.Error -> if (latestList == null) {
                        emit(ShopListState.Error(loadable.kind, loadable.message))
                    }

                    is Loadable.Content -> {
                        val list = loadable.data.items.firstOrNull()
                        if (list == null) {
                            emit(ShopListState.Empty)
                        } else if (list.id != currentListId) {
                            currentListId = list.id
                            latestList = list
                            latestEstimate = null
                            latestStale = loadable.isStale
                            latestRefreshFailed = loadable.refreshFailed
                            startDetail(list.id)
                            render()
                        }
                    }
                }
            }
        }
    }

    private fun startDetail(listId: String) {
        detailJob?.cancel()
        detailJob = viewModelScope.launch {
            coroutineScope {
                launch {
                    gateway.list(listId).collect { loadable ->
                        when (loadable) {
                            Loadable.Loading -> Unit

                            // The list no longer exists.
                            Loadable.Empty -> {
                                latestList = null
                                emit(ShopListState.Empty)
                            }

                            is Loadable.Error -> if (latestList == null) {
                                emit(ShopListState.Error(loadable.kind, loadable.message))
                            }

                            is Loadable.Content -> {
                                latestList = loadable.data
                                latestStale = loadable.isStale
                                latestRefreshFailed = loadable.refreshFailed
                                render()
                            }
                        }
                    }
                }
                launch {
                    gateway.estimate(listId).collect { loadable ->
                        when (loadable) {
                            is Loadable.Content -> {
                                latestEstimate = loadable.data
                                render()
                            }

                            else -> Unit
                        }
                    }
                }
            }
        }
    }

    private fun emit(next: ShopListState) {
        mutableState.value = next
    }

    private fun render() {
        val list = latestList ?: return
        val merged = mergeListWithOutbox(list, pendingEntries)
        val data = ShopListData(
            list = merged,
            estimate = latestEstimate,
            isStale = latestStale || localOffline,
            refreshFailed = latestRefreshFailed,
            retailers = availableRetailers,
            pendingSyncCount = groceryPendingCount(pendingEntries),
            pendingItemIds = pendingItemIds(merged.id, pendingEntries),
            notice = notice
        )
        emit(ShopListState.Content(data))
    }

    /** Ticks or unticks one item, updating the screen first and queueing the write offline. */
    fun toggleItem(item: GroceryItem) {
        setChecked(item, !item.checked)
    }

    private fun setChecked(item: GroceryItem, checked: Boolean, successNotice: String? = null) {
        val listId = currentListId ?: return
        latestList = latestList?.replaceItem(item.id, item.copy(checked = checked))
        render()
        viewModelScope.launch {
            when (val result = gateway.setItemChecked(listId, item.id, checked, item.version)) {
                is ApiResult.Success -> {
                    latestList = latestList?.replaceItem(result.data.id, result.data)
                    localOffline = false
                    if (successNotice != null) notice = successNotice
                    render()
                }

                is ApiResult.Offline -> {
                    localOffline = true
                    notice = OFFLINE_SAVED
                    render()
                }

                is ApiResult.Error -> {
                    latestList = latestList?.replaceItem(item.id, item)
                    notice = result.message.ifBlank { SYNC_FAILED }
                    render()
                }
            }
        }
    }

    /** Adds a list item to the pantry and ticks it off the shopping list. */
    fun alreadyHaveIt(item: GroceryItem) {
        viewModelScope.launch {
            val body = PantryItemCreateBody(
                name = item.name,
                quantity = item.quantity,
                unit = item.unit,
                expiresOn = null
            )
            when (val result = gateway.createPantryItem(body)) {
                is ApiResult.Success -> setChecked(item, true, "Added ${item.name} to your pantry.")

                is ApiResult.Offline -> {
                    localOffline = true
                    notice = OFFLINE_SAVED
                    render()
                    setChecked(item, true)
                }

                is ApiResult.Error -> {
                    notice = result.message.ifBlank { "Couldn't add that to your pantry. Try again." }
                    render()
                }
            }
        }
    }

    /** Chooses the retailer for the list and remembers it through the outbox when offline. */
    fun selectRetailer(retailer: Retailer) {
        val listId = currentListId ?: return
        val previous = latestList ?: return
        latestList = previous.copy(retailer = retailer)
        render()
        viewModelScope.launch {
            when (val result = gateway.updateRetailer(listId, retailer)) {
                is ApiResult.Success -> {
                    latestList = result.data
                    localOffline = false
                    render()
                }

                is ApiResult.Offline -> {
                    localOffline = true
                    notice = OFFLINE_SAVED
                    render()
                }

                is ApiResult.Error -> {
                    latestList = previous
                    notice = result.message.ifBlank { "Couldn't change the retailer. Try again." }
                    render()
                }
            }
        }
    }

    /** Sends queued offline writes now, then refreshes the list from the server. */
    fun syncNow() {
        viewModelScope.launch {
            val result = gateway.drainOutbox()
            when {
                result.isComplete -> {
                    localOffline = false
                    notice = "All changes synced."
                    refresh()
                }

                result.offline -> {
                    localOffline = true
                    notice = "Still offline. Your changes are saved and will sync later."
                    render()
                }

                else -> {
                    notice = result.error?.message?.ifBlank { null } ?: "Couldn't sync. Try again."
                    render()
                }
            }
        }
    }

    /** Reloads the list and its estimate. */
    fun refresh() {
        currentListId = null
        latestEstimate = null
        startLists()
    }

    /** Reloads after an error. */
    fun retry() {
        if (mutableState.value is ShopListState.Error) {
            latestList = null
            refresh()
        } else {
            refresh()
        }
    }

    /** The plain-text list for sharing and copying. */
    fun shareText(): String? {
        val list = latestList ?: return null
        return shareListText(mergeListWithOutbox(list, pendingEntries), latestEstimate)
    }

    /** Shows a short message such as "List copied." or a missing search page note. */
    fun notify(message: String) {
        notice = message
        render()
    }

    /** Clears the current toast or notice. */
    fun dismissNotice() {
        notice = null
        render()
    }
}

private fun GroceryList.replaceItem(itemId: String, item: GroceryItem): GroceryList = copy(
    items = items.map { existing -> if (existing.id == itemId) item else existing }
)
