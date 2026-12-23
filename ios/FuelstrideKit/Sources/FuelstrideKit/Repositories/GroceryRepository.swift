import Foundation

/// Cached-first, then fresh access to grocery lists, pantry, estimates and
/// retailers. Offline item tick-offs are applied to the cache and queued.
public struct GroceryRepository: Sendable {
    let api: APIClient
    let cache: any CacheStore
    let outbox: any OutboxStore
    let loader: RepositoryLoader

    public init(
        api: APIClient,
        cache: any CacheStore,
        outbox: any OutboxStore,
        now: @escaping @Sendable () -> Date = { Date() }
    ) {
        self.api = api
        self.cache = cache
        self.outbox = outbox
        self.loader = RepositoryLoader(cache: cache, now: now, hasConnection: api.hasConnection)
    }

    public func lists(
        query: PaginationQuery = PaginationQuery()
    ) -> AsyncStream<Loadable<GroceryListsResponse>> {
        loader.stream(
            key: cacheKey("grocery.lists", query: query),
            isEmpty: { $0.items.isEmpty },
            fetch: { [api] in
                await api.listGroceryLists(query: query)
            }
        )
    }

    public func list(id: String) -> AsyncStream<Loadable<GroceryList>> {
        loader.stream(key: "grocery.list.\(id)") { [api] in
            await api.getGroceryList(id: id)
        }
    }

    public func estimate(listId: String) -> AsyncStream<Loadable<GroceryListEstimateResponse>> {
        loader.stream(
            key: "grocery.estimate.\(listId)",
            isEmpty: { $0.items.isEmpty },
            fetch: { [api] in
                await api.getGroceryEstimate(listId: listId)
            }
        )
    }

    public func pantry(
        query: PaginationQuery = PaginationQuery()
    ) -> AsyncStream<Loadable<PantryListResponse>> {
        loader.stream(
            key: cacheKey("grocery.pantry", query: query),
            isEmpty: { $0.items.isEmpty },
            fetch: { [api] in
                await api.listPantry(query: query)
            }
        )
    }

    public func retailers(
        query: PaginationQuery = PaginationQuery()
    ) -> AsyncStream<Loadable<RetailerListResponse>> {
        loader.stream(
            key: cacheKey("grocery.retailers", query: query),
            isEmpty: { $0.items.isEmpty },
            fetch: { [api] in
                await api.listRetailers(query: query)
            }
        )
    }

    public func createList(_ body: GroceryListCreateBody) async -> APIResult<GroceryList> {
        await api.createGroceryList(body)
    }

    public func updateList(id: String, body: GroceryListUpdateBody) async -> APIResult<GroceryList> {
        await api.updateGroceryList(id: id, body: body)
    }

    public func updateItem(
        listId: String,
        itemId: String,
        body: GroceryItemUpdateBody
    ) async -> APIResult<GroceryItem> {
        let result = await api.updateGroceryItem(listId: listId, itemId: itemId, body: body)
        if result.isOffline {
            do {
                let bodyData = try JSONEncoder().encode(body)
                let item = OutboxItem(
                    method: HTTPMethod.patch.rawValue,
                    path: "/v1/grocery-lists/\(listId)/items/\(itemId)",
                    body: bodyData
                )
                try await outbox.enqueue(item)
            } catch {
                return .failure(APIError(
                    code: .internalError,
                    message: "Could not queue the offline update"
                ))
            }
            await applyOptimisticItemUpdate(listId: listId, itemId: itemId, body: body)
        }
        return result
    }

    public func createPantryItem(_ body: PantryItemCreateBody) async -> APIResult<PantryItem> {
        await api.createPantryItem(body)
    }

    public func updatePantryItem(id: String, body: PantryItemUpdateBody) async -> APIResult<PantryItem> {
        await api.updatePantryItem(id: id, body: body)
    }

    public func deletePantryItem(id: String) async -> APIResult<EmptyResponse> {
        await api.deletePantryItem(id: id)
    }

    public func createPrice(_ body: PriceObservationCreateBody) async -> APIResult<PriceObservation> {
        await api.createPrice(body)
    }

    public func scanReceipt(_ body: ReceiptScanBody) async -> APIResult<JobAcceptedResponse> {
        await api.scanReceipt(body)
    }

    public func flushOutbox() async -> OutboxFlushResult {
        await OutboxUploader(store: outbox, api: api).flush()
    }

    private func applyOptimisticItemUpdate(
        listId: String,
        itemId: String,
        body: GroceryItemUpdateBody
    ) async {
        let key = "grocery.list.\(listId)"
        guard let entry = try? await cache.entry(forKey: key),
              let list = try? JSONDecoder().decode(GroceryList.self, from: entry.data)
        else {
            return
        }
        let updatedItems = list.items.map { item -> GroceryItem in
            guard item.id == itemId else { return item }
            return GroceryItem(
                id: item.id,
                name: item.name,
                quantity: body.quantity ?? item.quantity,
                unit: item.unit,
                grams: item.grams,
                aisle: item.aisle,
                checked: body.checked ?? item.checked,
                fromRecipeIds: item.fromRecipeIds,
                version: item.version + 1,
                estimate: item.estimate
            )
        }
        let updatedList = GroceryList(
            id: list.id,
            userId: list.userId,
            mealPlanId: list.mealPlanId,
            title: list.title,
            retailer: list.retailer,
            items: updatedItems
        )
        if let data = try? JSONEncoder().encode(updatedList) {
            try? await cache.set(CachedEntry(data: data, fetchedAt: entry.fetchedAt), forKey: key)
        }
    }
}
