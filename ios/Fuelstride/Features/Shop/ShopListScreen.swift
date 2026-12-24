import FuelstrideDesign
import FuelstrideKit
import SwiftUI

private struct PantrySheetItem: Identifiable {
    let model: ShopPantryViewModel
    var id: ObjectIdentifier { ObjectIdentifier(model) }
}

private struct ReceiptSheetItem: Identifiable {
    let model: ShopReceiptViewModel
    var id: ObjectIdentifier { ObjectIdentifier(model) }
}

private struct PriceBookSheetItem: Identifiable {
    let model: ShopPriceBookViewModel
    var id: ObjectIdentifier { ObjectIdentifier(model) }
}

/// The current grocery list as a till receipt under its estimated total, with retailer chips and a
/// glass cluster for the pantry, price book and receipt scanner.
struct ShopListScreen: View {
    let model: ShopListViewModel

    @State private var pantrySheet: PantrySheetItem?
    @State private var priceBookSheet: PriceBookSheetItem?

    @State private var receiptSheet: ReceiptSheetItem?

    var body: some View {
        Screen {
            switch model.state {
            case .loading:
                ShopListLoading()
            case .error(let error):
                ErrorState(
                    title: error.title,
                    message: error.message,
                    systemImage: error == .offline ? .warning : .error
                ) {
                    Task { await model.refresh() }
                }
            case .empty:
                if let failure = model.refreshFailure {
                    RefreshNotice(failure: failure) {
                        Task { await model.refresh() }
                    }
                }
                EmptyState(
                    title: "No grocery list yet",
                    message: "Add a meal plan's week to a grocery list from the Fuel tab and it will show up here.",
                    systemImage: .groceryList,
                    actionTitle: "Refresh"
                ) {
                    Task { await model.refresh() }
                }
            case .content(let list, _):
                ShopListContent(model: model, list: list)
            }
        }
        .safeAreaInset(edge: .bottom, spacing: 0) {
            if model.state.hasContent {
                ShopBottomBar(
                    model: model,
                    onOpenPantry: openPantry,
                    onOpenPriceBook: openPriceBook,
                    onScanReceipt: openReceipt
                )
            }
        }
        .navigationTitle("Shop")
        .fieldTopBar(.fuel, isOn: model.state.hasContent || model.state == .loading)
        .refreshable { await model.refresh() }
        .sheet(item: $pantrySheet) { sheet in
            NavigationStack {
                ShopPantryScreen(model: sheet.model)
                    .toolbar {
                        ToolbarItem(placement: .cancellationAction) {
                            SwiftUI.Button("Done") { pantrySheet = nil }
                        }
                    }
            }
        }
        .sheet(item: $priceBookSheet) { sheet in
            NavigationStack {
                ShopPriceBookScreen(model: sheet.model)
                    .toolbar {
                        ToolbarItem(placement: .cancellationAction) {
                            SwiftUI.Button("Done") { priceBookSheet = nil }
                        }
                    }
            }
        }
        .sheet(item: $receiptSheet) { sheet in
            ShopReceiptScreen(model: sheet.model) {
                receiptSheet = nil
            }
        }
    }

    private func openPantry() {
        pantrySheet = PantrySheetItem(model: ShopPantryViewModel(service: model.shopService))
    }

    private func openPriceBook() {
        priceBookSheet = PriceBookSheetItem(model: ShopPriceBookViewModel(service: model.shopService))
    }

    private func openReceipt() {
        receiptSheet = ReceiptSheetItem(model: ShopReceiptViewModel(service: model.shopService))
    }
}
