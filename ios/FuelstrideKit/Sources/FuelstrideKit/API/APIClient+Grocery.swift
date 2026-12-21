import Foundation

extension APIClient {
    public func listGroceryLists(
        query: PaginationQuery = PaginationQuery()
    ) async -> APIResult<GroceryListsResponse> {
        await perform(.get, path: "/v1/grocery-lists", queryItems: queryItems(query))
    }

    public func createGroceryList(_ body: GroceryListCreateBody) async -> APIResult<GroceryList> {
        await perform(.post, path: "/v1/grocery-lists", bodyData: encodeBody(body))
    }

    public func getGroceryList(id: String) async -> APIResult<GroceryList> {
        await perform(.get, path: "/v1/grocery-lists/\(id)")
    }

    public func updateGroceryList(
        id: String,
        body: GroceryListUpdateBody
    ) async -> APIResult<GroceryList> {
        await perform(.patch, path: "/v1/grocery-lists/\(id)", bodyData: encodeBody(body))
    }

    public func updateGroceryItem(
        listId: String,
        itemId: String,
        body: GroceryItemUpdateBody
    ) async -> APIResult<GroceryItem> {
        await perform(
            .patch,
            path: "/v1/grocery-lists/\(listId)/items/\(itemId)",
            bodyData: encodeBody(body)
        )
    }

    public func getGroceryEstimate(
        listId: String,
        retailer: Retailer? = nil
    ) async -> APIResult<GroceryListEstimateResponse> {
        await perform(
            .get,
            path: "/v1/grocery-lists/\(listId)/estimate",
            queryItems: queryItems(GroceryListEstimateQuery(retailer: retailer))
        )
    }

    public func listPantry(
        query: PaginationQuery = PaginationQuery()
    ) async -> APIResult<PantryListResponse> {
        await perform(.get, path: "/v1/pantry", queryItems: queryItems(query))
    }

    public func createPantryItem(_ body: PantryItemCreateBody) async -> APIResult<PantryItem> {
        await perform(.post, path: "/v1/pantry", bodyData: encodeBody(body))
    }

    public func updatePantryItem(id: String, body: PantryItemUpdateBody) async -> APIResult<PantryItem> {
        await perform(.patch, path: "/v1/pantry/\(id)", bodyData: encodeBody(body))
    }

    public func deletePantryItem(id: String) async -> APIResult<EmptyResponse> {
        await perform(.delete, path: "/v1/pantry/\(id)")
    }

    public func createPrice(_ body: PriceObservationCreateBody) async -> APIResult<PriceObservation> {
        await perform(.post, path: "/v1/prices", bodyData: encodeBody(body))
    }

    public func scanReceipt(_ body: ReceiptScanBody) async -> APIResult<JobAcceptedResponse> {
        await perform(.post, path: "/v1/receipts", bodyData: encodeBody(body))
    }

    public func listRetailers(
        query: PaginationQuery = PaginationQuery()
    ) async -> APIResult<RetailerListResponse> {
        await perform(.get, path: "/v1/retailers", queryItems: queryItems(query))
    }
}
