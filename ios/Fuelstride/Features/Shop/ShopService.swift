import Foundation
import FuelstrideKit

/// Everything the Shop screens need from the data layer. The live
/// implementation wraps `GroceryRepository` and the API client; tests and
/// previews use a stub.
@MainActor
protocol ShopService: AnyObject {
    func lists() -> AsyncStream<Loadable<ShopListsData>>
    func list(id: String) -> AsyncStream<Loadable<ShopListData>>
    func estimate(listId: String) -> AsyncStream<Loadable<ShopEstimateData>>
    func retailers() -> AsyncStream<Loadable<[Retailer]>>

    func updateItem(
        listId: String,
        itemId: String,
        body: GroceryItemUpdateBody
    ) async -> APIResult<ShopItem>
    func updateList(id: String, body: GroceryListUpdateBody) async -> APIResult<ShopListData>
    func flushOutbox() async -> OutboxFlushResult
    func pendingOutboxItems() async throws -> [OutboxItem]

    func pantry() -> AsyncStream<Loadable<[ShopPantryItem]>>
    func createPantryItem(_ body: PantryItemCreateBody) async -> APIResult<ShopPantryItem>
    func updatePantryItem(id: String, body: PantryItemUpdateBody) async -> APIResult<ShopPantryItem>
    func deletePantryItem(id: String) async -> APIResult<Bool>

    func createPrice(_ body: PriceObservationCreateBody) async -> APIResult<ShopSavedPrice>

    func scanReceipt(_ body: ReceiptScanBody) async -> APIResult<ShopReceiptSubmission>
    func receiptJob(id: String) async -> APIResult<ShopReceiptJob>
}

/// Mapping from the API models in `FuelstrideKit` to the Shop screens' models.
enum ShopMapping {
    static func mapLoadable<Value: Sendable, Mapped: Sendable>(
        _ state: Loadable<Value>,
        _ transform: (Value) -> Mapped
    ) -> Loadable<Mapped> {
        switch state {
        case .loading: .loading
        case .content(let value, let isStale): .content(transform(value), isStale: isStale)
        case .empty: .empty
        case .error(let error): .error(error)
        case .refreshFailed(let error): .refreshFailed(error)
        }
    }

    static func listPage(_ page: GroceryListsResponse) -> ShopListsData {
        ShopListsData(lists: page.items.map(list))
    }

    static func list(_ list: GroceryList) -> ShopListData {
        ShopListData(
            id: list.id,
            title: list.title,
            retailer: list.retailer,
            items: list.items.map(item)
        )
    }

    static func item(_ item: GroceryItem) -> ShopItem {
        ShopItem(
            id: item.id,
            name: item.name,
            quantity: item.quantity,
            unit: item.unit,
            aisle: item.aisle,
            estimate: item.estimate.map(estimate),
            checked: item.checked,
            version: item.version
        )
    }

    static func estimate(_ estimate: PriceEstimate) -> ShopPriceEstimate {
        ShopPriceEstimate(
            cents: estimate.cents,
            basis: estimate.basis,
            observedAt: estimate.observedAt,
            retailer: estimate.retailer
        )
    }

    static func estimate(_ response: GroceryListEstimateResponse) -> ShopEstimateData {
        ShopEstimateData(
            listId: response.listId,
            totalCents: response.totalCents,
            items: response.items.map { item in
                ShopEstimateItem(itemId: item.itemId, estimate: estimate(item.estimate))
            }
        )
    }

    static func retailers(_ response: RetailerListResponse) -> [Retailer] {
        response.items.map(\.id)
    }

    static func pantry(_ page: PantryListResponse) -> [ShopPantryItem] {
        page.items.map(pantryItem)
    }

    static func pantryItem(_ item: PantryItem) -> ShopPantryItem {
        ShopPantryItem(
            id: item.id,
            name: item.name,
            quantity: item.quantity,
            unit: item.unit,
            expiresOn: item.expiresOn
        )
    }

    static func savedPrice(_ observation: PriceObservation) -> ShopSavedPrice {
        ShopSavedPrice(
            id: observation.id,
            name: observation.name,
            brand: observation.brand,
            retailer: observation.retailer,
            packSize: observation.packSize,
            packUnit: observation.packUnit,
            priceCents: observation.priceCents,
            observedAt: observation.observedAt
        )
    }
}
