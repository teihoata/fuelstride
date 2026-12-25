import FuelstrideDesign
import FuelstrideKit
import SwiftUI
import UIKit

/// The loaded list: the hero with retailer and total, then the receipt.
struct ShopListContent: View {
    let model: ShopListViewModel
    let list: ShopListData

    var body: some View {
        FieldHero(.fuel) {
            ShopRetailerChips(model: model)
            ShopTotal(model: model)
        }
        ShopReceiptCard(model: model, list: list)
    }
}

/// The retailer used for the per-item search links.
struct ShopRetailerChips: View {
    let model: ShopListViewModel

    var body: some View {
        ScrollView(.horizontal, showsIndicators: false) {
            HStack(spacing: GeneratedTokens.Spacing.sm) {
                ForEach(model.availableRetailers, id: \.self) { retailer in
                    Chip(
                        ShopRetailers.displayName(retailer),
                        isSelected: retailer == model.selectedRetailer
                    ) {
                        Task { await model.changeRetailer(retailer) }
                    }
                }
            }
            .padding(.horizontal, GeneratedTokens.Spacing.screenGutter)
        }
        .padding(.horizontal, -GeneratedTokens.Spacing.screenGutter)
        .accessibilityElement(children: .contain)
        .accessibilityLabel("Retailer")
        .fuelstrideSensoryFeedback(.selection, trigger: model.selectedRetailer)
    }
}

/// The estimated total of what is still to be bought, the one obvious thing on the screen.
struct ShopTotal: View {
    let model: ShopListViewModel

    var body: some View {
        switch model.estimateState {
        case .loading:
            VStack(alignment: .leading, spacing: GeneratedTokens.Spacing.sm) {
                Skeleton(width: 200, height: 14, label: "Loading estimate label")
                Skeleton(width: 240, height: 64, shape: .sm, label: "Loading estimated total")
            }
        case .content where model.hasPricedItem:
            VStack(alignment: .leading, spacing: GeneratedTokens.Spacing.xs) {
                TillTotal(cents: model.leftToBuyCents, label: model.totalLabel)
                Text(model.estimateSummary, role: .bodyMedium)
            }
            .accessibilityElement(children: .ignore)
            .accessibilityLabel(model.totalSummary)
        case .error(let error):
            message(
                "Estimate unavailable",
                error == .offline
                    ? "Connect to see the estimated total."
                    : "Refresh in a moment to try again.",
                label: "Estimated total"
            )
        default:
            message("No estimate yet", model.unpricedDetail, label: model.totalLabel)
        }
    }

    private func message(_ title: String, _ detail: String, label: String) -> some View {
        VStack(alignment: .leading, spacing: GeneratedTokens.Spacing.xs) {
            Text(label, role: .eyebrow)
            Text(title, role: .headlineLarge)
                .accessibilityAddTraits(.isHeader)
            Text(detail, role: .bodyMedium)
        }
    }
}

/// The list as one receipt: aisle tabs, the trolley at the end, then share and copy.
struct ShopReceiptCard: View {
    let model: ShopListViewModel
    let list: ShopListData

    @Environment(\.openURL) private var openURL

    var body: some View {
        ReceiptList(
            headerLeading: "Fuelstride",
            headerTrailing: list.title,
            sections: model.receiptSections,
            onToggle: { id in
                Task { await model.toggle(itemID: id) }
            },
            actions: actions,
            footer: footer
        )
    }

    private func footer() -> ShopReceiptFooter {
        ShopReceiptFooter(model: model, isEmpty: list.items.isEmpty)
    }

    private func actions(_ id: String) -> [ReceiptAction] {
        guard let item = list.item(id: id) else { return [] }
        var actions: [ReceiptAction] = []
        if let url = model.searchURL(for: item) {
            actions.append(
                ReceiptAction("Search for \(item.name) at \(model.retailerDisplayName)", symbol: .search) {
                    openURL(url)
                }
            )
        }
        actions.append(
            ReceiptAction("Already have \(item.name), add to pantry", symbol: .pantry) {
                Task { await model.alreadyHave(itemID: id) }
            }
        )
        return actions
    }
}

/// The end of the receipt: the key to the price marks, then share and copy as quiet actions.
struct ShopReceiptFooter: View {
    let model: ShopListViewModel
    let isEmpty: Bool

    @Environment(\.scheme) private var scheme

    var body: some View {
        VStack(alignment: .leading, spacing: GeneratedTokens.Spacing.sm) {
            if isEmpty {
                Text("Nothing on the list yet.", role: .bodyMedium)
            }
            ForEach(model.priceLegend, id: \.self) { line in
                Text(line, role: .bodySmall)
                    .foregroundStyle(scheme.paperVariant)
            }
            Rectangle()
                .fill(scheme.paperRule)
                .frame(height: 1)
                .accessibilityHidden(true)
            ViewThatFits(in: .horizontal) {
                HStack(spacing: GeneratedTokens.Spacing.xl) {
                    actions
                }
                VStack(spacing: 0) {
                    actions
                }
            }
            .frame(maxWidth: .infinity)
        }
        .padding(.top, GeneratedTokens.Spacing.md)
    }

    @ViewBuilder
    private var actions: some View {
        ShareLink(item: model.shareText) {
            quietLabel(.share, "Share list")
        }
        .accessibilityLabel("Share list")
        .disabled(!model.canShare)
        SwiftUI.Button {
            UIPasteboard.general.string = model.shareText
            model.noteCopied()
        } label: {
            quietLabel(.copy, "Copy list")
        }
        .buttonStyle(PressedButtonStyle())
        .accessibilityLabel("Copy list")
        .disabled(!model.canShare)
    }

    private func quietLabel(_ symbol: FuelstrideSymbol, _ title: String) -> some View {
        HStack(spacing: GeneratedTokens.Spacing.xs) {
            Icon(symbol, size: 16)
            Text(title, role: .labelLarge)
        }
        .foregroundStyle(scheme.paperOnSurface)
        .frame(minHeight: 44)
        .contentShape(Rectangle())
    }
}

/// Glass chrome above the tab bar: short notices, then the three ways into prices and stock.
struct ShopBottomBar: View {
    let model: ShopListViewModel
    let onOpenPantry: () -> Void
    let onOpenPriceBook: () -> Void
    let onScanReceipt: () -> Void

    var body: some View {
        VStack(spacing: GeneratedTokens.Spacing.sm) {
            if model.notice != nil || model.syncStatus != nil || model.refreshFailure != nil {
                ShopToastStack(
                    notice: model.notice,
                    status: model.syncStatus,
                    failure: model.refreshFailure,
                    onRetry: { Task { await model.refresh() } },
                    onDismiss: { model.dismissNotice() }
                )
            }
            ActionCluster {
                ViewThatFits(in: .horizontal) {
                    HStack(spacing: GeneratedTokens.Spacing.xs) {
                        actions(showsTitles: true)
                    }
                    HStack(spacing: GeneratedTokens.Spacing.md) {
                        actions(showsTitles: false)
                    }
                }
            }
        }
        .padding(.horizontal, GeneratedTokens.Spacing.screenGutter)
        .padding(.bottom, GeneratedTokens.Spacing.sm)
    }

    @ViewBuilder
    private func actions(showsTitles: Bool) -> some View {
        // Each has a fill of its own: bare text on the glass vanished over the white receipt.
        action("Pantry", symbol: .pantry, variant: .tonal, showsTitle: showsTitles, perform: onOpenPantry)
        action("Price book", symbol: .price, variant: .tonal, showsTitle: showsTitles, perform: onOpenPriceBook)
        action("Scan receipt", symbol: .receipt, variant: .filled, showsTitle: showsTitles, perform: onScanReceipt)
    }

    private func action(
        _ title: String,
        symbol: FuelstrideSymbol,
        variant: ButtonVariant,
        showsTitle: Bool,
        perform: @escaping () -> Void
    ) -> some View {
        Button(variant: variant, accessibilityLabel: title, action: perform) {
            if showsTitle {
                Text(title, role: .labelLarge)
                    .fixedSize()
            } else {
                Icon(symbol, size: 24)
            }
        }
    }
}

/// Loading placeholders in the shape of the hero and the receipt.
struct ShopListLoading: View {
    var body: some View {
        FieldHero(.fuel) {
            Text("Loading your list", role: .titleMedium)
                .accessibilityAddTraits(.isHeader)
            VStack(alignment: .leading, spacing: GeneratedTokens.Spacing.sm) {
                Skeleton(width: 200, height: 14, label: "Loading estimate label")
                Skeleton(width: 240, height: 64, shape: .sm, label: "Loading estimated total")
            }
        }
        ReceiptSkeleton("Loading list items")
    }
}
