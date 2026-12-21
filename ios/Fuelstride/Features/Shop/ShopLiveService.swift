import Foundation
import FuelstrideKit

@MainActor
final class LiveShopService: ShopService {
    private let repository: GroceryRepository
    private let api: APIClient
    private let outbox: any OutboxStore

    init(
        repository: GroceryRepository,
        api: APIClient,
        outbox: any OutboxStore
    ) {
        self.repository = repository
        self.api = api
        self.outbox = outbox
    }

    static func live(baseURL: URL) -> LiveShopService {
        let cache: any CacheStore
        let outbox: any OutboxStore
        if let stores = try? AppDataStores.make() {
            cache = stores.cache
            outbox = stores.outbox
        } else {
            cache = InMemoryCacheStore()
            outbox = InMemoryOutboxStore()
        }
        let api = APIClient(baseURL: baseURL, tokenStore: KeychainTokenStore())
        let repository = GroceryRepository(api: api, cache: cache, outbox: outbox)
        return LiveShopService(repository: repository, api: api, outbox: outbox)
    }

    func lists() -> AsyncStream<Loadable<ShopListsData>> {
        mapStream(repository.lists(), ShopMapping.listPage)
    }

    func list(id: String) -> AsyncStream<Loadable<ShopListData>> {
        mapStream(repository.list(id: id), ShopMapping.list)
    }

    func estimate(listId: String) -> AsyncStream<Loadable<ShopEstimateData>> {
        mapStream(repository.estimate(listId: listId), ShopMapping.estimate)
    }

    func retailers() -> AsyncStream<Loadable<[Retailer]>> {
        mapStream(repository.retailers(), ShopMapping.retailers)
    }

    func updateItem(
        listId: String,
        itemId: String,
        body: GroceryItemUpdateBody
    ) async -> APIResult<ShopItem> {
        mapResult(await repository.updateItem(listId: listId, itemId: itemId, body: body)) {
            ShopMapping.item($0)
        }
    }

    func updateList(id: String, body: GroceryListUpdateBody) async -> APIResult<ShopListData> {
        mapResult(await repository.updateList(id: id, body: body)) {
            ShopMapping.list($0)
        }
    }

    func flushOutbox() async -> OutboxFlushResult {
        await repository.flushOutbox()
    }

    func pendingOutboxItems() async -> [OutboxItem] {
        (try? await outbox.items()) ?? []
    }

    func pantry() -> AsyncStream<Loadable<[ShopPantryItem]>> {
        mapStream(repository.pantry(), ShopMapping.pantry)
    }

    func createPantryItem(_ body: PantryItemCreateBody) async -> APIResult<ShopPantryItem> {
        mapResult(await repository.createPantryItem(body)) {
            ShopMapping.pantryItem($0)
        }
    }

    func updatePantryItem(id: String, body: PantryItemUpdateBody) async -> APIResult<ShopPantryItem> {
        mapResult(await repository.updatePantryItem(id: id, body: body)) {
            ShopMapping.pantryItem($0)
        }
    }

    func deletePantryItem(id: String) async -> APIResult<Bool> {
        switch await repository.deletePantryItem(id: id) {
        case .success:
            return .success(true)
        case .failure(let error):
            return .failure(error)
        case .offline:
            return .offline
        }
    }

    func createPrice(_ body: PriceObservationCreateBody) async -> APIResult<ShopSavedPrice> {
        mapResult(await repository.createPrice(body)) {
            ShopMapping.savedPrice($0)
        }
    }

    func scanReceipt(_ body: ReceiptScanBody) async -> APIResult<ShopReceiptSubmission> {
        mapResult(await repository.scanReceipt(body)) {
            ShopReceiptSubmission(jobId: $0.jobId)
        }
    }

    func receiptJob(id: String) async -> APIResult<ShopReceiptJob> {
        mapResult(await api.getJob(id: id)) {
            ShopReceiptParser.parse(job: $0)
        }
    }

    private func mapStream<Value: Sendable, Mapped: Sendable>(
        _ upstream: AsyncStream<Loadable<Value>>,
        _ transform: @escaping @Sendable (Value) -> Mapped
    ) -> AsyncStream<Loadable<Mapped>> {
        AsyncStream { continuation in
            let task = Task {
                for await state in upstream {
                    continuation.yield(ShopMapping.mapLoadable(state, transform))
                }
                continuation.finish()
            }
            continuation.onTermination = { _ in task.cancel() }
        }
    }

    private func mapResult<Value: Sendable, Mapped: Sendable>(
        _ result: APIResult<Value>,
        _ transform: (Value) -> Mapped
    ) -> APIResult<Mapped> {
        switch result {
        case .success(let value): .success(transform(value))
        case .failure(let error): .failure(error)
        case .offline: .offline
        }
    }
}
