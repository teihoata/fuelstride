package nz.fuelstride.app.feature.shop

import kotlinx.coroutines.flow.Flow
import nz.fuelstride.core.local.Outbox
import nz.fuelstride.core.local.OutboxDrainResult
import nz.fuelstride.core.local.OutboxEntry
import nz.fuelstride.core.local.OutboxReplayer
import nz.fuelstride.core.model.CreatePantryItemRequest
import nz.fuelstride.core.model.CreatePriceRequest
import nz.fuelstride.core.model.DeletePantryItemRequest
import nz.fuelstride.core.model.GetJobRequest
import nz.fuelstride.core.model.GroceryItem
import nz.fuelstride.core.model.GroceryItemParams
import nz.fuelstride.core.model.GroceryItemUpdateBody
import nz.fuelstride.core.model.GroceryList
import nz.fuelstride.core.model.GroceryListEstimateResponse
import nz.fuelstride.core.model.GroceryListParams
import nz.fuelstride.core.model.GroceryListUpdateBody
import nz.fuelstride.core.model.GroceryListsResponse
import nz.fuelstride.core.model.IdParams
import nz.fuelstride.core.model.Job
import nz.fuelstride.core.model.JobAcceptedResponse
import nz.fuelstride.core.model.ListRetailersRequest
import nz.fuelstride.core.model.PaginationQuery
import nz.fuelstride.core.model.PantryItem
import nz.fuelstride.core.model.PantryItemCreateBody
import nz.fuelstride.core.model.PantryItemUpdateBody
import nz.fuelstride.core.model.PantryListResponse
import nz.fuelstride.core.model.PriceObservation
import nz.fuelstride.core.model.PriceObservationCreateBody
import nz.fuelstride.core.model.ReceiptScanBody
import nz.fuelstride.core.model.Retailer
import nz.fuelstride.core.model.RetailerListResponse
import nz.fuelstride.core.model.ScanReceiptRequest
import nz.fuelstride.core.model.UpdateGroceryItemRequest
import nz.fuelstride.core.model.UpdateGroceryListRequest
import nz.fuelstride.core.model.UpdatePantryItemRequest
import nz.fuelstride.core.network.ApiClient
import nz.fuelstride.core.network.ApiResult
import nz.fuelstride.core.repository.GroceryRepository
import nz.fuelstride.core.repository.Loadable

/**
 * The data access the Shop screens need, behind an interface so the view models can be tested
 * with fakes. [CoreShopGateway] wires the real repositories and API client.
 */
@Suppress("TooManyFunctions")
interface ShopGateway {
    fun lists(): Flow<Loadable<GroceryListsResponse>>

    fun list(id: String): Flow<Loadable<GroceryList>>

    fun estimate(id: String): Flow<Loadable<GroceryListEstimateResponse>>

    fun pantry(): Flow<Loadable<PantryListResponse>>

    fun outbox(): Flow<List<OutboxEntry>>

    suspend fun setItemChecked(listId: String, itemId: String, checked: Boolean, version: Int): ApiResult<GroceryItem>

    suspend fun updateRetailer(listId: String, retailer: Retailer): ApiResult<GroceryList>

    suspend fun createPantryItem(body: PantryItemCreateBody): ApiResult<PantryItem>

    suspend fun updatePantryItem(id: String, body: PantryItemUpdateBody): ApiResult<PantryItem>

    suspend fun deletePantryItem(id: String): ApiResult<Unit>

    suspend fun createPrice(body: PriceObservationCreateBody): ApiResult<PriceObservation>

    suspend fun scanReceipt(body: ReceiptScanBody): ApiResult<JobAcceptedResponse>

    suspend fun job(id: String): ApiResult<Job>

    suspend fun retailers(): ApiResult<RetailerListResponse>

    suspend fun drainOutbox(): OutboxDrainResult
}

/** The production [ShopGateway] backed by the data layer from A02. */
@Suppress("TooManyFunctions")
class CoreShopGateway(
    private val grocery: GroceryRepository,
    private val api: ApiClient,
    private val outboxStore: Outbox,
    private val replayer: OutboxReplayer
) : ShopGateway {
    override fun lists(): Flow<Loadable<GroceryListsResponse>> = grocery.lists()

    override fun list(id: String): Flow<Loadable<GroceryList>> = grocery.list(id)

    override fun estimate(id: String): Flow<Loadable<GroceryListEstimateResponse>> = grocery.estimate(id)

    override fun pantry(): Flow<Loadable<PantryListResponse>> = grocery.pantry()

    override fun outbox(): Flow<List<OutboxEntry>> = outboxStore.observePending()

    override suspend fun setItemChecked(
        listId: String,
        itemId: String,
        checked: Boolean,
        version: Int
    ): ApiResult<GroceryItem> = grocery.updateItem(
        UpdateGroceryItemRequest(
            params = GroceryItemParams(id = listId, itemId = itemId),
            body = GroceryItemUpdateBody(version = version, checked = checked)
        )
    )

    override suspend fun updateRetailer(listId: String, retailer: Retailer): ApiResult<GroceryList> =
        grocery.updateList(
            UpdateGroceryListRequest(
                params = GroceryListParams(id = listId),
                body = GroceryListUpdateBody(retailer = retailer)
            )
        )

    override suspend fun createPantryItem(body: PantryItemCreateBody): ApiResult<PantryItem> =
        grocery.createPantryItem(CreatePantryItemRequest(body))

    override suspend fun updatePantryItem(id: String, body: PantryItemUpdateBody): ApiResult<PantryItem> =
        grocery.updatePantryItem(UpdatePantryItemRequest(IdParams(id), body))

    override suspend fun deletePantryItem(id: String): ApiResult<Unit> =
        grocery.deletePantryItem(DeletePantryItemRequest(IdParams(id)))

    override suspend fun createPrice(body: PriceObservationCreateBody): ApiResult<PriceObservation> =
        api.createPrice(CreatePriceRequest(body))

    override suspend fun scanReceipt(body: ReceiptScanBody): ApiResult<JobAcceptedResponse> =
        api.scanReceipt(ScanReceiptRequest(body))

    override suspend fun job(id: String): ApiResult<Job> = api.getJob(GetJobRequest(IdParams(id)))

    override suspend fun retailers(): ApiResult<RetailerListResponse> =
        api.listRetailers(ListRetailersRequest(PaginationQuery()))

    override suspend fun drainOutbox(): OutboxDrainResult = replayer.drain()
}
