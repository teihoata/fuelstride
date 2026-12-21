package nz.fuelstride.app.feature.shop

import kotlinx.coroutines.flow.Flow
import kotlinx.coroutines.flow.MutableStateFlow
import nz.fuelstride.core.local.OutboxDrainResult
import nz.fuelstride.core.local.OutboxEntry
import nz.fuelstride.core.model.GroceryItem
import nz.fuelstride.core.model.GroceryList
import nz.fuelstride.core.model.GroceryListEstimateResponse
import nz.fuelstride.core.model.GroceryListsResponse
import nz.fuelstride.core.model.Job
import nz.fuelstride.core.model.JobAcceptedResponse
import nz.fuelstride.core.model.PantryItem
import nz.fuelstride.core.model.PantryItemCreateBody
import nz.fuelstride.core.model.PantryItemUpdateBody
import nz.fuelstride.core.model.PantryListResponse
import nz.fuelstride.core.model.PriceObservation
import nz.fuelstride.core.model.PriceObservationCreateBody
import nz.fuelstride.core.model.ReceiptScanBody
import nz.fuelstride.core.model.Retailer
import nz.fuelstride.core.model.RetailerListResponse
import nz.fuelstride.core.network.ApiResult
import nz.fuelstride.core.repository.Loadable

/** A scriptable in-memory [ShopGateway] for view model tests. */
@Suppress("TooManyFunctions")
class FakeShopGateway : ShopGateway {
    val listsFlow = MutableStateFlow<Loadable<GroceryListsResponse>>(Loadable.Loading)
    val listFlows = mutableMapOf<String, MutableStateFlow<Loadable<GroceryList>>>()
    val estimateFlows = mutableMapOf<String, MutableStateFlow<Loadable<GroceryListEstimateResponse>>>()
    val pantryFlow = MutableStateFlow<Loadable<PantryListResponse>>(Loadable.Loading)
    val outboxFlow = MutableStateFlow<List<OutboxEntry>>(emptyList())

    var retailersResult: ApiResult<RetailerListResponse> = ApiResult.Success(
        RetailerListResponse(
            items = listOf(Retailer.PAKNSAVE, Retailer.WOOLWORTHS_NZ, Retailer.NEW_WORLD),
            nextCursor = null
        )
    )

    var setItemCheckedHandler: suspend (String, String, Boolean) -> ApiResult<GroceryItem> = { _, _, _ ->
        error("setItemChecked not configured")
    }
    var updateRetailerHandler: suspend (String, Retailer) -> ApiResult<GroceryList> = { _, _ ->
        error("updateRetailer not configured")
    }
    var createPantryHandler: suspend (PantryItemCreateBody) -> ApiResult<PantryItem> = {
        error("createPantryItem not configured")
    }
    var updatePantryHandler: suspend (String, PantryItemUpdateBody) -> ApiResult<PantryItem> = { _, _ ->
        error("updatePantryItem not configured")
    }
    var deletePantryHandler: suspend (String) -> ApiResult<Unit> = {
        error("deletePantryItem not configured")
    }
    var createPriceHandler: suspend (PriceObservationCreateBody) -> ApiResult<PriceObservation> = {
        error("createPrice not configured")
    }
    var scanReceiptHandler: suspend (ReceiptScanBody) -> ApiResult<JobAcceptedResponse> = {
        error("scanReceipt not configured")
    }
    var jobHandler: suspend (String) -> ApiResult<Job> = { error("job not configured") }
    var drainResult: OutboxDrainResult = OutboxDrainResult(applied = 0, remaining = 0)
    var drainHandler: (suspend () -> OutboxDrainResult)? = null

    override fun lists(): Flow<Loadable<GroceryListsResponse>> = listsFlow

    override fun list(id: String): Flow<Loadable<GroceryList>> =
        listFlows.getOrPut(id) { MutableStateFlow(Loadable.Loading) }

    override fun estimate(id: String): Flow<Loadable<GroceryListEstimateResponse>> =
        estimateFlows.getOrPut(id) { MutableStateFlow(Loadable.Loading) }

    override fun pantry(): Flow<Loadable<PantryListResponse>> = pantryFlow

    override fun outbox(): Flow<List<OutboxEntry>> = outboxFlow

    override suspend fun setItemChecked(listId: String, itemId: String, checked: Boolean): ApiResult<GroceryItem> =
        setItemCheckedHandler(listId, itemId, checked)

    override suspend fun updateRetailer(listId: String, retailer: Retailer): ApiResult<GroceryList> =
        updateRetailerHandler(listId, retailer)

    override suspend fun createPantryItem(body: PantryItemCreateBody): ApiResult<PantryItem> = createPantryHandler(body)

    override suspend fun updatePantryItem(id: String, body: PantryItemUpdateBody): ApiResult<PantryItem> =
        updatePantryHandler(id, body)

    override suspend fun deletePantryItem(id: String): ApiResult<Unit> = deletePantryHandler(id)

    override suspend fun createPrice(body: PriceObservationCreateBody): ApiResult<PriceObservation> =
        createPriceHandler(body)

    override suspend fun scanReceipt(body: ReceiptScanBody): ApiResult<JobAcceptedResponse> = scanReceiptHandler(body)

    override suspend fun job(id: String): ApiResult<Job> = jobHandler(id)

    override suspend fun retailers(): ApiResult<RetailerListResponse> = retailersResult

    override suspend fun drainOutbox(): OutboxDrainResult = drainHandler?.invoke() ?: drainResult
}
