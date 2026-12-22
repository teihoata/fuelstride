import FuelstrideDesign
import SwiftUI

private struct ReceiptSheetItem: Identifiable {
    let model: ShopReceiptViewModel
    var id: ObjectIdentifier { ObjectIdentifier(model) }
}

/// The price book: add a price by hand or scan a receipt.
struct ShopPriceBookScreen: View {
    let model: ShopPriceBookViewModel

    @State private var showingManualPrice = false
    @State private var receiptSheet: ReceiptSheetItem?

    var body: some View {
        Screen {
            Text(
                "Prices you add go into your own price book. Estimates on your list use them first.",
                role: .bodyMedium,
                colorRole: .onSurfaceVariant
            )
            entryActions
            priceContent
        }
        .shopToasts(
            notice: model.notice,
            status: model.state.isStale ? "Showing saved prices. Connect to refresh." : nil
        ) {
            model.dismissNotice()
        }
        .navigationTitle("Price book")
        .sheet(isPresented: $showingManualPrice) {
            ShopManualPriceForm(model: model) {
                showingManualPrice = false
            }
        }
        .sheet(item: $receiptSheet) { sheet in
            ShopReceiptScreen(model: sheet.model) {
                receiptSheet = nil
            }
        }
    }

    private var entryActions: some View {
        VStack(alignment: .leading, spacing: GeneratedTokens.Spacing.sm) {
            Button(variant: .filled, action: openManualPrice) {
                HStack(spacing: GeneratedTokens.Spacing.xs) {
                    Icon(.add, size: 18)
                    Text("Add a price by hand", role: .labelLarge)
                }
            }
            Button(variant: .tonal, action: openReceipt) {
                HStack(spacing: GeneratedTokens.Spacing.xs) {
                    Icon(.receipt, size: 18)
                    Text("Scan a receipt", role: .labelLarge)
                }
            }
        }
    }

    @ViewBuilder
    private var priceContent: some View {
        switch model.state {
        case .loading:
            ShopPriceBookLoading()
        case .error(let error):
            ErrorState(
                title: error.title,
                message: error.message,
                systemImage: .warning
            )
        case .empty:
            EmptyState(
                title: "No prices added yet",
                message: "Add a price by hand or scan a receipt to start your own price book.",
                systemImage: .price,
                actionTitle: "Add a price"
            ) {
                openManualPrice()
            }
        case .content(let prices, _):
            Text(pricesTitle(prices.count), role: .headlineMedium)
                .accessibilityAddTraits(.isHeader)
            ReceiptList(
                headerLeading: "Fuelstride",
                headerTrailing: "Your prices",
                sections: [ReceiptSection(id: "prices", title: "Price book", lines: prices.map(line))],
                showsCheckboxes: false
            )
        }
    }

    private func line(_ price: ShopSavedPrice) -> ReceiptLine {
        let pack = "\(ShopFormat.amount(price.packSize)) \(price.packUnit)"
        var parts = [ShopRetailers.displayName(price.retailer)]
        if let brand = price.brand, !brand.isEmpty {
            parts.insert(brand, at: 0)
        }
        if let observedAt = price.observedAt, let date = ShopFormat.observedDate(observedAt) {
            parts.append(date)
        }
        let detail = parts.joined(separator: " · ")
        let amount = ShopFormat.money(price.priceCents)
        return ReceiptLine(
            id: price.id,
            name: price.name,
            quantity: pack,
            price: amount,
            detail: detail,
            spokenLabel: price.name,
            spokenValue: "\(amount), \(pack), \(detail)"
        )
    }

    private func pricesTitle(_ count: Int) -> String {
        count == 1 ? "1 price added" : "\(count) prices added"
    }

    private func openManualPrice() {
        model.clearFormError()
        showingManualPrice = true
    }

    private func openReceipt() {
        receiptSheet = ReceiptSheetItem(model: ShopReceiptViewModel(service: model.shopService))
    }
}

/// Loading placeholders for the price book.
struct ShopPriceBookLoading: View {
    var body: some View {
        VStack(alignment: .leading, spacing: GeneratedTokens.Spacing.md) {
            Text("Loading prices", role: .headlineMedium)
                .accessibilityAddTraits(.isHeader)
            ReceiptSkeleton("Loading price list", rows: 3)
        }
        .accessibilityElement(children: .contain)
    }
}
