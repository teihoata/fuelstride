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
            if let notice = model.notice {
                ShopNoticeView(notice: notice) {
                    model.dismissNotice()
                }
            }
            Text(
                "Prices you add go into your own price book. Estimates on your list use them first.",
                role: .bodyMedium,
                colorRole: .onSurfaceVariant
            )
            entryActions
            priceContent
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
        case .content(let prices, let isStale):
            if isStale {
                Banner(
                    "Showing saved prices",
                    message: "Connect to refresh.",
                    kind: .warning
                )
            }
            Text(pricesTitle(prices.count), role: .titleMedium)
                .accessibilityAddTraits(.isHeader)
            ListGroup {
                ForEach(prices) { price in
                    ShopSavedPriceRow(price: price)
                    if price.id != prices.last?.id {
                        Divider()
                    }
                }
            }
        }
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

/// One saved price row.
struct ShopSavedPriceRow: View {
    let price: ShopSavedPrice

    @Environment(\.scheme) private var scheme

    var body: some View {
        HStack(alignment: .top, spacing: GeneratedTokens.Spacing.md) {
            Icon(.price, size: 20, colorRole: .onSurfaceVariant)
            VStack(alignment: .leading, spacing: 2) {
                Text(price.name, role: .bodyLarge)
                Text(subtitle, role: .bodySmall, colorRole: .onSurfaceVariant)
            }
            Spacer(minLength: GeneratedTokens.Spacing.sm)
            Text(
                ShopFormat.money(price.priceCents),
                role: .titleMedium,
                colorRole: .onSurface,
                monospacedDigits: true
            )
        }
        .padding(.horizontal, GeneratedTokens.Spacing.cardPadding)
        .padding(.vertical, GeneratedTokens.Spacing.md)
        .frame(minHeight: 44)
        .foregroundStyle(scheme.color(.onSurface))
    }

    private var subtitle: String {
        var parts: [String] = [ShopRetailers.displayName(price.retailer)]
        let pack = "\(ShopFormat.amount(price.packSize)) \(price.packUnit)"
        parts.append(pack)
        if let brand = price.brand, !brand.isEmpty {
            parts.insert(brand, at: 0)
        }
        if let observedAt = price.observedAt, let date = ShopFormat.observedDate(observedAt) {
            parts.append(date)
        }
        return parts.joined(separator: " · ")
    }
}

/// Loading placeholders for the price book.
struct ShopPriceBookLoading: View {
    var body: some View {
        VStack(alignment: .leading, spacing: GeneratedTokens.Spacing.md) {
            Text("Loading prices", role: .titleMedium)
                .accessibilityAddTraits(.isHeader)
            Card {
                VStack(alignment: .leading, spacing: GeneratedTokens.Spacing.sm) {
                    Skeleton(width: 140, height: 18, label: "Loading price name")
                    Skeleton(width: 200, height: 14, label: "Loading price detail")
                }
            }
        }
        .accessibilityElement(children: .contain)
    }
}
