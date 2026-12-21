package nz.fuelstride.core.repository

import java.util.UUID
import kotlinx.coroutines.flow.Flow
import nz.fuelstride.core.local.Outbox
import nz.fuelstride.core.local.ResponseCache
import nz.fuelstride.core.model.CreateGroceryListRequest
import nz.fuelstride.core.model.CreatePantryItemRequest
import nz.fuelstride.core.model.DeletePantryItemRequest
import nz.fuelstride.core.model.FuelstrideJson
import nz.fuelstride.core.model.GetGroceryEstimateRequest
import nz.fuelstride.core.model.GetGroceryListRequest
import nz.fuelstride.core.model.GroceryItem
import nz.fuelstride.core.model.GroceryItemParams
import nz.fuelstride.core.model.GroceryItemUpdateBody
import nz.fuelstride.core.model.GroceryList
import nz.fuelstride.core.model.GroceryListCreateBody
import nz.fuelstride.core.model.GroceryListEstimateResponse
import nz.fuelstride.core.model.GroceryListParams
import nz.fuelstride.core.model.GroceryListUpdateBody
import nz.fuelstride.core.model.GroceryListsResponse
import nz.fuelstride.core.model.IdParams
import nz.fuelstride.core.model.ListGroceryListsRequest
import nz.fuelstride.core.model.ListPantryRequest
import nz.fuelstride.core.model.MeResponse
import nz.fuelstride.core.model.PaginationQuery
import nz.fuelstride.core.model.PantryItem
import nz.fuelstride.core.model.PantryItemCreateBody
import nz.fuelstride.core.model.PantryItemUpdateBody
import nz.fuelstride.core.model.PantryListResponse
import nz.fuelstride.core.model.UpdateGroceryItemRequest
import nz.fuelstride.core.model.UpdateGroceryListRequest
import nz.fuelstride.core.model.UpdatePantryItemRequest
import nz.fuelstride.core.network.ApiClient
import nz.fuelstride.core.network.ApiResult

/** Grocery lists, their items, price estimates and the pantry. */
@Suppress("TooManyFunctions")
public class GroceryRepository(
    private val api: ApiClient,
    private val cache: ResponseCache,
    private val outbox: Outbox,
    private val clock: () -> Long = System::currentTimeMillis,
    private val idGenerator: () -> String = { UUID.randomUUID().toString() }
) {
    public fun lists(query: PaginationQuery = PaginationQuery()): Flow<Loadable<GroceryListsResponse>> = CachedRead(
        cache = cache,
        cacheKey = listsKey(query),
        area = AREA,
        serializer = GroceryListsResponse.serializer(),
        clock = clock,
        fetch = { api.listGroceryLists(ListGroceryListsRequest(query)) }
    ).observe()

    public fun list(id: String): Flow<Loadable<GroceryList>> = CachedRead(
        cache = cache,
        cacheKey = listKey(id),
        area = AREA,
        serializer = GroceryList.serializer(),
        clock = clock,
        fetch = { api.getGroceryList(GetGroceryListRequest(GroceryListParams(id))) }
    ).observe()

    public fun pantry(query: PaginationQuery = PaginationQuery()): Flow<Loadable<PantryListResponse>> = CachedRead(
        cache = cache,
        cacheKey = pantryKey(query),
        area = AREA,
        serializer = PantryListResponse.serializer(),
        clock = clock,
        fetch = { api.listPantry(ListPantryRequest(query)) }
    ).observe()

    public fun estimate(listId: String): Flow<Loadable<GroceryListEstimateResponse>> = CachedRead(
        cache = cache,
        cacheKey = "grocery:estimate:$listId",
        area = AREA,
        serializer = GroceryListEstimateResponse.serializer(),
        clock = clock,
        fetch = {
            api.getGroceryEstimate(GetGroceryEstimateRequest(GroceryListParams(listId)))
        }
    ).observe()

    public suspend fun createList(request: CreateGroceryListRequest): ApiResult<GroceryList> {
        val result = api.createGroceryList(request)
        when (result) {
            is ApiResult.Success -> {
                cache.put(listKey(result.data.id), AREA, result.data, GroceryList.serializer(), clock())
                patchCachedListsPages { page -> page.copy(items = listOf(result.data) + page.items) }
            }

            is ApiResult.Offline -> {
                val local = GroceryList(
                    id = idGenerator(),
                    userId = currentUserId(),
                    mealPlanId = request.body.mealPlanId,
                    title = request.body.title,
                    retailer = request.body.retailer,
                    items = emptyList()
                )
                cache.put(listKey(local.id), AREA, local, GroceryList.serializer(), clock())
                patchCachedListsPages { page -> page.copy(items = listOf(local) + page.items) }
                outbox.enqueue(
                    area = AREA,
                    operation = "create-grocery-list",
                    method = "POST",
                    path = "/v1/grocery-lists",
                    body = FuelstrideJson.encodeToString(GroceryListCreateBody.serializer(), request.body)
                )
            }

            is ApiResult.Error -> Unit
        }
        return result
    }

    public suspend fun updateList(request: UpdateGroceryListRequest): ApiResult<GroceryList> {
        val result = api.updateGroceryList(request)
        when (result) {
            is ApiResult.Success -> {
                cache.put(listKey(result.data.id), AREA, result.data, GroceryList.serializer(), clock())
                patchCachedListsPages { page ->
                    page.copy(items = page.items.map { list -> if (list.id == result.data.id) result.data else list })
                }
            }

            is ApiResult.Offline -> {
                patchCachedList(request.params.id) { list ->
                    list.copy(
                        title = request.body.title ?: list.title,
                        retailer = request.body.retailer ?: list.retailer
                    )
                }
                patchCachedListsPages { page ->
                    page.copy(
                        items = page.items.map { list ->
                            if (list.id == request.params.id) {
                                list.copy(
                                    title = request.body.title ?: list.title,
                                    retailer = request.body.retailer ?: list.retailer
                                )
                            } else {
                                list
                            }
                        }
                    )
                }
                outbox.enqueue(
                    area = AREA,
                    operation = "update-grocery-list",
                    method = "PATCH",
                    path = "/v1/grocery-lists/${request.params.id}",
                    body = FuelstrideJson.encodeToString(GroceryListUpdateBody.serializer(), request.body)
                )
            }

            is ApiResult.Error -> Unit
        }
        return result
    }

    public suspend fun updateItem(request: UpdateGroceryItemRequest): ApiResult<GroceryItem> {
        val listId = request.params.id
        val itemId = request.params.itemId
        val result = api.updateGroceryItem(request)
        when (result) {
            is ApiResult.Success -> applyItem(listId, result.data)

            is ApiResult.Offline -> {
                val cachedList = cache.get(listKey(listId), GroceryList.serializer())?.data
                val existing = cachedList?.items?.firstOrNull { it.id == itemId }
                if (existing != null) {
                    applyItem(
                        listId,
                        existing.copy(
                            checked = request.body.checked ?: existing.checked,
                            quantity = request.body.quantity ?: existing.quantity
                        )
                    )
                }
                outbox.enqueue(
                    area = AREA,
                    operation = "update-grocery-item",
                    method = "PATCH",
                    path = "/v1/grocery-lists/$listId/items/$itemId",
                    body = FuelstrideJson.encodeToString(GroceryItemUpdateBody.serializer(), request.body)
                )
            }

            is ApiResult.Error -> Unit
        }
        return result
    }

    public suspend fun createPantryItem(request: CreatePantryItemRequest): ApiResult<PantryItem> {
        val result = api.createPantryItem(request)
        when (result) {
            is ApiResult.Success -> patchCachedPantryPages { page ->
                page.copy(items = page.items + result.data)
            }

            is ApiResult.Offline -> {
                val local = PantryItem(
                    id = idGenerator(),
                    userId = currentUserId(),
                    name = request.body.name,
                    quantity = request.body.quantity,
                    unit = request.body.unit,
                    expiresOn = request.body.expiresOn
                )
                patchCachedPantryPages { page -> page.copy(items = page.items + local) }
                outbox.enqueue(
                    area = AREA,
                    operation = "create-pantry-item",
                    method = "POST",
                    path = "/v1/pantry",
                    body = FuelstrideJson.encodeToString(PantryItemCreateBody.serializer(), request.body)
                )
            }

            is ApiResult.Error -> Unit
        }
        return result
    }

    public suspend fun updatePantryItem(request: UpdatePantryItemRequest): ApiResult<PantryItem> {
        val result = api.updatePantryItem(request)
        when (result) {
            is ApiResult.Success -> patchCachedPantryPages { page ->
                page.copy(
                    items = page.items.map { item ->
                        if (item.id == result.data.id) result.data else item
                    }
                )
            }

            is ApiResult.Offline -> {
                patchCachedPantryPages { page ->
                    page.copy(
                        items = page.items.map { item ->
                            if (item.id == request.params.id) {
                                item.copy(
                                    name = request.body.name ?: item.name,
                                    quantity = request.body.quantity ?: item.quantity,
                                    unit = request.body.unit ?: item.unit,
                                    expiresOn = request.body.expiresOn ?: item.expiresOn
                                )
                            } else {
                                item
                            }
                        }
                    )
                }
                outbox.enqueue(
                    area = AREA,
                    operation = "update-pantry-item",
                    method = "PATCH",
                    path = "/v1/pantry/${request.params.id}",
                    body = FuelstrideJson.encodeToString(PantryItemUpdateBody.serializer(), request.body)
                )
            }

            is ApiResult.Error -> Unit
        }
        return result
    }

    public suspend fun deletePantryItem(request: DeletePantryItemRequest): ApiResult<Unit> {
        val result = api.deletePantryItem(request)
        when (result) {
            is ApiResult.Success -> patchCachedPantryPages { page ->
                page.copy(items = page.items.filterNot { item -> item.id == request.params.id })
            }

            is ApiResult.Offline -> {
                patchCachedPantryPages { page ->
                    page.copy(items = page.items.filterNot { item -> item.id == request.params.id })
                }
                outbox.enqueue(
                    area = AREA,
                    operation = "delete-pantry-item",
                    method = "DELETE",
                    path = "/v1/pantry/${request.params.id}"
                )
            }

            is ApiResult.Error -> Unit
        }
        return result
    }

    private suspend fun applyItem(listId: String, item: GroceryItem) {
        patchCachedList(listId) { list ->
            list.copy(items = list.items.map { existing -> if (existing.id == item.id) item else existing })
        }
        patchCachedListsPages { page ->
            page.copy(
                items = page.items.map { list ->
                    if (list.id == listId) {
                        list.copy(
                            items = list.items.map { existing ->
                                if (existing.id == item.id) item else existing
                            }
                        )
                    } else {
                        list
                    }
                }
            )
        }
    }

    private suspend fun patchCachedList(listId: String, transform: (GroceryList) -> GroceryList) {
        val cached = cache.get(listKey(listId), GroceryList.serializer()) ?: return
        cache.put(listKey(listId), AREA, transform(cached.data), GroceryList.serializer(), clock())
    }

    private suspend fun patchCachedListsPages(transform: (GroceryListsResponse) -> GroceryListsResponse) {
        val keys = cache.keysForArea(AREA).filter { it.startsWith(LISTS_KEY_PREFIX) }
        keys.forEach { key ->
            val cached = cache.get(key, GroceryListsResponse.serializer()) ?: return@forEach
            cache.put(key, AREA, transform(cached.data), GroceryListsResponse.serializer(), clock())
        }
    }

    private suspend fun patchCachedPantryPages(transform: (PantryListResponse) -> PantryListResponse) {
        val keys = cache.keysForArea(AREA).filter { it.startsWith(PANTRY_KEY_PREFIX) }
        keys.forEach { key ->
            val cached = cache.get(key, PantryListResponse.serializer()) ?: return@forEach
            cache.put(key, AREA, transform(cached.data), PantryListResponse.serializer(), clock())
        }
    }

    private suspend fun currentUserId(): String = cache.get("account:me", MeResponse.serializer())?.data?.user?.id ?: ""

    private fun listsKey(query: PaginationQuery): String = "$LISTS_KEY_PREFIX${query.cursor ?: ""}:${query.limit ?: ""}"

    private fun listKey(id: String): String = "grocery:list:$id"

    private fun pantryKey(query: PaginationQuery): String =
        "$PANTRY_KEY_PREFIX${query.cursor ?: ""}:${query.limit ?: ""}"

    private companion object {
        private const val AREA = "grocery"
        private const val LISTS_KEY_PREFIX = "grocery:lists:"
        private const val PANTRY_KEY_PREFIX = "grocery:pantry:"
    }
}
