import FuelstrideDesign
import FuelstrideKit
import SwiftUI

/// Shared preview helpers for the Shop screens.
enum ShopPreviewSupport {
    @MainActor
    static func service() -> ShopStubService {
        ShopStubService()
    }

    @MainActor
    static func listModel(
        state: ShopLoadState<ShopListData>,
        estimateState: ShopLoadState<ShopEstimateData> = .content(ShopPreviewData.estimate, isStale: false),
        pending: [String: Bool] = [:],
        notice: ShopNotice? = nil
    ) -> ShopListViewModel {
        let model = ShopListViewModel(
            service: service(),
            state: state,
            estimateState: estimateState,
            retailersState: .content(ShopPreviewData.retailers, isStale: false),
            pendingEdits: pending
        )
        model.notice = notice
        if state.isStale {
            model.refreshes = RefreshTracker(failure: .offline)
        }
        return model
    }

    @MainActor
    static func pantryModel(state: ShopLoadState<[ShopPantryItem]>) -> ShopPantryViewModel {
        let model = ShopPantryViewModel(service: service(), state: state)
        if state.isStale {
            model.refreshes = RefreshTracker(failure: .offline)
        }
        return model
    }

    @MainActor
    static func priceBookModel(state: ShopLoadState<[ShopSavedPrice]>) -> ShopPriceBookViewModel {
        ShopPriceBookViewModel(service: service(), state: state)
    }

    @MainActor
    static func receiptModel(state: ShopReceiptViewModel.State) -> ShopReceiptViewModel {
        ShopReceiptViewModel(service: service(), state: state)
    }
}

/// Applies a preview mode to a Shop screen.
struct ShopPreviewShell<Content: View>: View {
    let mode: PreviewMode
    let content: Content

    init(_ mode: PreviewMode, @ViewBuilder content: () -> Content) {
        self.mode = mode
        self.content = content()
    }

    var body: some View {
        content
            .background(mode.scheme.color(.surface).ignoresSafeArea())
            .foregroundStyle(mode.scheme.color(.onSurface))
            .fuelstrideScheme(mode.scheme)
            .dynamicTypeSize(mode.dynamicTypeSize)
    }
}
