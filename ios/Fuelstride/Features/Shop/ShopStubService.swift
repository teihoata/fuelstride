import Foundation
import FuelstrideKit

/// A configurable `ShopService` for tests and previews.
@MainActor
final class ShopStubService: ShopService {
    var listSummaryStates: [Loadable<ShopListsData>] = []
    var listStates: [Loadable<ShopListData>] = []
    var estimateStates: [Loadable<ShopEstimateData>] = []
    var retailerStates: [Loadable<[Retailer]>] = []
    var pantryStates: [Loadable<[ShopPantryItem]>] = []

    var pendingOutbox: [OutboxItem] = []
    var pendingOutboxReadError: Error?
    var flushHandler: () async -> OutboxFlushResult = {
        OutboxFlushResult(sent: 0, remaining: 0, stoppedOffline: false)
    }

    var updateItemHandler: (String, String, GroceryItemUpdateBody) async -> APIResult<ShopItem> = { _, _, _ in
        .failure(APIError(code: .internalError, message: "No update handler"))
    }
    var updateListHandler: (String, GroceryListUpdateBody) async -> APIResult<ShopListData> = { _, _ in
        .failure(APIError(code: .internalError, message: "No update handler"))
    }
    var createPantryHandler: (PantryItemCreateBody) async -> APIResult<ShopPantryItem> = { _ in
        .failure(APIError(code: .internalError, message: "No pantry handler"))
    }
    var updatePantryHandler: (String, PantryItemUpdateBody) async -> APIResult<ShopPantryItem> = { _, _ in
        .failure(APIError(code: .internalError, message: "No pantry handler"))
    }
    var deletePantryHandler: (String) async -> APIResult<Bool> = { _ in
        .failure(APIError(code: .internalError, message: "No pantry handler"))
    }
    var createPriceHandler: (PriceObservationCreateBody) async -> APIResult<ShopSavedPrice> = { _ in
        .failure(APIError(code: .internalError, message: "No price handler"))
    }
    var scanReceiptHandler: (ReceiptScanBody) async -> APIResult<ShopReceiptSubmission> = { _ in
        .failure(APIError(code: .internalError, message: "No receipt handler"))
    }
    var receiptJobHandler: (String) async -> APIResult<ShopReceiptJob> = { _ in
        .failure(APIError(code: .internalError, message: "No job handler"))
    }

    private(set) var listsCallCount = 0
    private(set) var listCallIDs: [String] = []
    private(set) var updateItemCalls: [UpdateItemCall] = []
    private(set) var updateListCalls: [GroceryListUpdateBody] = []
    private(set) var createPantryCalls: [PantryItemCreateBody] = []
    private(set) var updatePantryCalls: [(id: String, body: PantryItemUpdateBody)] = []
    private(set) var deletePantryIDs: [String] = []
    private(set) var createPriceCalls: [PriceObservationCreateBody] = []
    private(set) var scanReceiptCalls: [ReceiptScanBody] = []
    private(set) var receiptJobIDs: [String] = []
    private(set) var flushCallCount = 0

    struct UpdateItemCall {
        let listId: String
        let itemId: String
        let body: GroceryItemUpdateBody
    }

    func lists() -> AsyncStream<Loadable<ShopListsData>> {
        listsCallCount += 1
        return stream(of: listSummaryStates)
    }

    func list(id: String) -> AsyncStream<Loadable<ShopListData>> {
        listCallIDs.append(id)
        return stream(of: listStates)
    }

    func estimate(listId: String) -> AsyncStream<Loadable<ShopEstimateData>> {
        stream(of: estimateStates)
    }

    func retailers() -> AsyncStream<Loadable<[Retailer]>> {
        stream(of: retailerStates)
    }

    func updateItem(
        listId: String,
        itemId: String,
        body: GroceryItemUpdateBody
    ) async -> APIResult<ShopItem> {
        updateItemCalls.append(UpdateItemCall(listId: listId, itemId: itemId, body: body))
        let result = await updateItemHandler(listId, itemId, body)
        if result.isOffline, let encoded = try? JSONEncoder().encode(body) {
            pendingOutbox.append(OutboxItem(
                id: UUID().uuidString,
                method: "PATCH",
                path: "/v1/grocery-lists/\(listId)/items/\(itemId)",
                body: encoded
            ))
        }
        return result
    }

    func updateList(id: String, body: GroceryListUpdateBody) async -> APIResult<ShopListData> {
        updateListCalls.append(body)
        return await updateListHandler(id, body)
    }

    func flushOutbox() async -> OutboxFlushResult {
        flushCallCount += 1
        return await flushHandler()
    }

    func pendingOutboxItems() async throws -> [OutboxItem] {
        if let pendingOutboxReadError {
            throw pendingOutboxReadError
        }
        return pendingOutbox
    }

    func pantry() -> AsyncStream<Loadable<[ShopPantryItem]>> {
        stream(of: pantryStates)
    }

    func createPantryItem(_ body: PantryItemCreateBody) async -> APIResult<ShopPantryItem> {
        createPantryCalls.append(body)
        return await createPantryHandler(body)
    }

    func updatePantryItem(id: String, body: PantryItemUpdateBody) async -> APIResult<ShopPantryItem> {
        updatePantryCalls.append((id: id, body: body))
        return await updatePantryHandler(id, body)
    }

    func deletePantryItem(id: String) async -> APIResult<Bool> {
        deletePantryIDs.append(id)
        return await deletePantryHandler(id)
    }

    func createPrice(_ body: PriceObservationCreateBody) async -> APIResult<ShopSavedPrice> {
        createPriceCalls.append(body)
        return await createPriceHandler(body)
    }

    func scanReceipt(_ body: ReceiptScanBody) async -> APIResult<ShopReceiptSubmission> {
        scanReceiptCalls.append(body)
        return await scanReceiptHandler(body)
    }

    func receiptJob(id: String) async -> APIResult<ShopReceiptJob> {
        receiptJobIDs.append(id)
        return await receiptJobHandler(id)
    }

    private func stream<Value: Sendable>(of states: [Loadable<Value>]) -> AsyncStream<Loadable<Value>> {
        AsyncStream { continuation in
            for state in states {
                continuation.yield(state)
            }
            continuation.finish()
        }
    }
}

enum ShopStubError: Error {
    case outboxReadFailed
}

/// Invented sample data for previews and view-model tests.
enum ShopPreviewData {
    static let listID = "list-week"
    static let oatsID = "item-oats"
    static let bananasID = "item-bananas"
    static let milkID = "item-milk"

    static let oats = ShopItem(
        id: oatsID,
        name: "Rolled oats",
        quantity: 500,
        unit: .gram,
        aisle: .pantry,
        estimate: ShopPriceEstimate(
            cents: 450,
            basis: .ownPrice,
            observedAt: "2026-12-12T10:30:00Z",
            retailer: .woolworthsNZ
        ),
        checked: false
    )

    static let bananas = ShopItem(
        id: bananasID,
        name: "Bananas",
        quantity: 6,
        unit: .each,
        aisle: .produce,
        estimate: ShopPriceEstimate(
            cents: 320,
            basis: .nationalAverage,
            observedAt: "2026-12-16T00:00:00Z",
            retailer: nil
        ),
        checked: false
    )

    static let milk = ShopItem(
        id: milkID,
        name: "Milk",
        quantity: 2,
        unit: .each,
        aisle: .dairyEggs,
        estimate: ShopPriceEstimate(
            cents: 510,
            basis: .ownPrice,
            observedAt: "2026-12-12T10:30:00Z",
            retailer: .woolworthsNZ
        ),
        checked: false
    )

    static let list = ShopListData(
        id: listID,
        title: "Week of 21/12/2026",
        retailer: .paknsave,
        items: [bananas, milk, oats]
    )

    static let checkedList = ShopListData(
        id: listID,
        title: "Week of 21/12/2026",
        retailer: .paknsave,
        items: [
            ShopItem(
                id: bananasID,
                name: "Bananas",
                quantity: 6,
                unit: .each,
                aisle: .produce,
                estimate: bananas.estimate,
                checked: true
            ),
            milk,
            oats
        ]
    )

    static let lists = ShopListsData(lists: [list])

    static let estimate = ShopEstimateData(
        listId: listID,
        totalCents: 1280,
        items: [
            ShopEstimateItem(
                itemId: bananasID,
                estimate: ShopPriceEstimate(
                    cents: 320,
                    basis: .nationalAverage,
                    observedAt: "2026-12-16T00:00:00Z",
                    retailer: nil
                )
            ),
            ShopEstimateItem(
                itemId: milkID,
                estimate: ShopPriceEstimate(
                    cents: 510,
                    basis: .ownPrice,
                    observedAt: "2026-12-12T10:30:00Z",
                    retailer: .woolworthsNZ
                )
            ),
            ShopEstimateItem(
                itemId: oatsID,
                estimate: ShopPriceEstimate(
                    cents: 450,
                    basis: .ownPrice,
                    observedAt: "2026-12-12T10:30:00Z",
                    retailer: .woolworthsNZ
                )
            )
        ]
    )

    static let retailers: [Retailer] = [
        .woolworthsNZ, .paknsave, .newWorld, .fourSquare
    ]

    static let pantryItems: [ShopPantryItem] = [
        ShopPantryItem(
            id: "pantry-oats",
            name: "Rolled oats",
            quantity: 750,
            unit: .gram,
            expiresOn: "2027-03-01"
        ),
        ShopPantryItem(
            id: "pantry-rice",
            name: "Brown rice",
            quantity: 1,
            unit: .each,
            expiresOn: nil
        )
    ]

    static let savedPrice = ShopSavedPrice(
        id: "price-oats",
        name: "Rolled oats",
        brand: "Harraways",
        retailer: .newWorld,
        packSize: 1000,
        packUnit: "g",
        priceCents: 549,
        observedAt: "2026-12-20T03:00:00Z"
    )

    static let receiptLines: [ShopReceiptLine] = [
        ShopReceiptLine(
            id: "line-oats",
            name: "Rolled oats",
            brand: "Harraways",
            retailer: .newWorld,
            storeName: "New World Victoria Park",
            packSize: 1000,
            packUnit: "g",
            priceCents: 549,
            unitPriceCents: 549,
            unitPriceBasis: .kg,
            isSpecial: false
        ),
        ShopReceiptLine(
            id: "line-bananas",
            name: "Bananas",
            retailer: .newWorld,
            packSize: 1,
            packUnit: "kg",
            priceCents: 349,
            unitPriceCents: 349,
            unitPriceBasis: .kg,
            isSpecial: true
        )
    ]
}
