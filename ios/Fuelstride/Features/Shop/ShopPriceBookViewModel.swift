import Foundation
import FuelstrideKit
import Observation

/// The price book: prices added by hand during this session. There is no list
/// route for saved prices, so the screen shows what has been added here.
@MainActor
@Observable
final class ShopPriceBookViewModel {
    @ObservationIgnored private let service: any ShopService

    private(set) var state: ShopLoadState<[ShopSavedPrice]>
    private(set) var isSaving = false
    var notice: ShopNotice?
    var formError: String?

    init(service: any ShopService, state: ShopLoadState<[ShopSavedPrice]> = .empty) {
        self.service = service
        self.state = state
    }

    var shopService: any ShopService {
        service
    }

    var savedPrices: [ShopSavedPrice] {
        state.value ?? []
    }

    func save(_ draft: ShopPriceDraft) async -> Bool {
        let body: PriceObservationCreateBody
        do {
            body = try draft.makeBody()
        } catch let error as ShopDraftError {
            formError = error.message
            return false
        } catch {
            formError = "Check the price details and try again."
            return false
        }
        formError = nil
        isSaving = true
        defer { isSaving = false }
        let result = await service.createPrice(body)
        switch result {
        case .success(let price):
            append(price)
            notice = ShopNotice(kind: .success, title: "Saved \(price.name) to your price book")
            return true
        case .offline:
            notice = ShopNotice(
                kind: .warning,
                title: "You're offline",
                message: "Prices can be added when you're back online."
            )
            return false
        case .failure(let error):
            notice = ShopNotice(
                kind: .error,
                title: "Couldn't save that price",
                message: error.message
            )
            return false
        }
    }

    func dismissNotice() {
        notice = nil
    }

    func clearFormError() {
        formError = nil
    }

    private func append(_ price: ShopSavedPrice) {
        if case .content(var prices, let stale) = state {
            prices.insert(price, at: 0)
            state = .content(prices, isStale: stale)
        } else {
            state = .content([price], isStale: false)
        }
    }
}
