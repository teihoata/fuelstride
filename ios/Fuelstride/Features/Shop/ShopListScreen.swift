import FuelstrideDesign
import SwiftUI
import UIKit

/// The current grocery list: grouped by aisle with offline tick-off, estimate,
/// retailer picker, share, copy, pantry and price book entries.
struct ShopListScreen: View {
    let model: ShopListViewModel

    @State private var showingPantry = false
    @State private var showingPriceBook = false
    @State private var pantryModel: ShopPantryViewModel?
    @State private var priceBookModel: ShopPriceBookViewModel?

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
                EmptyState(
                    title: "No grocery list yet",
                    message: "Add a meal plan's week to a grocery list from the Fuel tab and it will show up here.",
                    systemImage: .groceryList,
                    actionTitle: "Refresh"
                ) {
                    Task { await model.refresh() }
                }
            case .content(let list, let isStale):
                ShopListContent(
                    model: model,
                    list: list,
                    isStale: isStale,
                    onOpenPantry: openPantry,
                    onOpenPriceBook: openPriceBook
                )
            }
        }
        .navigationTitle("Shop")
        .toolbar { toolbarContent }
        .refreshable { await model.refresh() }
        .sheet(isPresented: $showingPantry) { pantrySheet }
        .sheet(isPresented: $showingPriceBook) { priceBookSheet }
        .fuelstrideSensoryFeedback(.selection, trigger: model.toggleTrigger)
        .fuelstrideSensoryFeedback(.success, trigger: model.completionTrigger)
    }

    @ToolbarContentBuilder
    private var toolbarContent: some ToolbarContent {
        ToolbarItemGroup(placement: .topBarTrailing) {
            ShareLink(item: model.shareText) {
                Image(systemName: FuelstrideSymbol.share.systemName)
                    .frame(width: 44, height: 44)
            }
            .accessibilityLabel("Share list")
            .disabled(!model.canShare)
            SwiftUI.Button {
                UIPasteboard.general.string = model.shareText
                model.noteCopied()
            } label: {
                Image(systemName: FuelstrideSymbol.copy.systemName)
                    .frame(width: 44, height: 44)
            }
            .accessibilityLabel("Copy list")
            .disabled(!model.canShare)
        }
    }

    @ViewBuilder
    private var pantrySheet: some View {
        if let pantryModel {
            NavigationStack {
                ShopPantryScreen(model: pantryModel)
                    .toolbar {
                        ToolbarItem(placement: .cancellationAction) {
                            SwiftUI.Button("Done") { showingPantry = false }
                        }
                    }
            }
        }
    }

    @ViewBuilder
    private var priceBookSheet: some View {
        if let priceBookModel {
            NavigationStack {
                ShopPriceBookScreen(model: priceBookModel)
                    .toolbar {
                        ToolbarItem(placement: .cancellationAction) {
                            SwiftUI.Button("Done") { showingPriceBook = false }
                        }
                    }
            }
        }
    }

    private func openPantry() {
        pantryModel = ShopPantryViewModel(service: model.shopService)
        showingPantry = true
    }

    private func openPriceBook() {
        priceBookModel = ShopPriceBookViewModel(service: model.shopService)
        showingPriceBook = true
    }
}

/// The loaded list content, grouped by aisle.
struct ShopListContent: View {
    let model: ShopListViewModel
    let list: ShopListData
    let isStale: Bool
    let onOpenPantry: () -> Void
    let onOpenPriceBook: () -> Void

    var body: some View {
        if isStale {
            Banner(
                "Showing saved list",
                message: "Connect to refresh. Ticked items stay saved on this phone.",
                kind: .warning
            )
        }
        if model.pendingCount > 0 {
            Banner(
                "Waiting to sync",
                message: pendingMessage,
                kind: .info
            )
        }
        if let notice = model.notice {
            ShopNoticeView(notice: notice) {
                model.dismissNotice()
            }
        }
        ShopEstimateCard(model: model)
        ShopRetailerPicker(model: model)
        ShopListActions(onOpenPantry: onOpenPantry, onOpenPriceBook: onOpenPriceBook)
        if list.items.isEmpty {
            Text("Nothing on the list yet.", role: .bodyMedium, colorRole: .onSurfaceVariant)
        } else {
            ForEach(model.groupedItems) { group in
                ShopAisleSection(group: group, model: model)
            }
        }
    }

    private var pendingMessage: String {
        let count = model.pendingCount
        return count == 1
            ? "1 ticked change will sync when you're back online."
            : "\(count) ticked changes will sync when you're back online."
    }
}

/// The estimated total with its basis and age.
struct ShopEstimateCard: View {
    let model: ShopListViewModel

    var body: some View {
        Card {
            VStack(alignment: .leading, spacing: GeneratedTokens.Spacing.sm) {
                Text("Estimated total", role: .labelLarge, colorRole: .onSurfaceVariant)
                estimateContent
            }
        }
    }

    @ViewBuilder
    private var estimateContent: some View {
        switch model.estimateState {
        case .loading:
            Skeleton(
                width: 140,
                height: 40,
                shape: .sm,
                label: "Loading estimated total"
            )
        case .content(let estimate, _) where !estimate.items.isEmpty:
            Text(
                ShopFormat.money(estimate.totalCents),
                role: .headlineLarge,
                monospacedDigits: true
            )
            Text(model.estimateSummary, role: .bodySmall, colorRole: .onSurfaceVariant)
        case .error(let error):
            Text("Estimate unavailable", role: .titleMedium)
            Text(
                error == .offline
                    ? "Connect to see the estimated total."
                    : "Refresh in a moment to try again.",
                role: .bodySmall,
                colorRole: .onSurfaceVariant
            )
        default:
            Text("No estimate yet", role: .titleMedium)
            Text(
                "Add a price by hand or scan a receipt and it will show here.",
                role: .bodySmall,
                colorRole: .onSurfaceVariant
            )
        }
    }
}

/// The retailer used for the per-item search links.
struct ShopRetailerPicker: View {
    let model: ShopListViewModel

    var body: some View {
        Picker(
            "Retailer",
            selection: Binding(
                get: { model.selectedRetailer ?? model.availableRetailers.first ?? .other },
                set: { retailer in
                    Task { await model.changeRetailer(retailer) }
                }
            ),
            options: model.availableRetailers
        ) {
            ShopRetailers.displayName($0)
        }
    }
}

/// Entry points to the pantry and the price book.
struct ShopListActions: View {
    let onOpenPantry: () -> Void
    let onOpenPriceBook: () -> Void

    var body: some View {
        ViewThatFits(in: .horizontal) {
            HStack(spacing: GeneratedTokens.Spacing.md) {
                buttons
            }
            VStack(alignment: .leading, spacing: GeneratedTokens.Spacing.sm) {
                buttons
            }
        }
    }

    @ViewBuilder
    private var buttons: some View {
        Button(variant: .tonal, action: onOpenPantry) {
            HStack(spacing: GeneratedTokens.Spacing.xs) {
                Icon(.pantry, size: 18)
                Text("Pantry", role: .labelLarge)
            }
        }
        Button(variant: .outlined, action: onOpenPriceBook) {
            HStack(spacing: GeneratedTokens.Spacing.xs) {
                Icon(.price, size: 18)
                Text("Price book", role: .labelLarge)
            }
        }
    }
}

/// One aisle heading and its grouped rows.
struct ShopAisleSection: View {
    let group: ShopAisleGroup
    let model: ShopListViewModel

    var body: some View {
        VStack(alignment: .leading, spacing: GeneratedTokens.Spacing.sm) {
            Text(group.title, role: .titleMedium)
                .accessibilityAddTraits(.isHeader)
            ListGroup {
                ForEach(group.items) { item in
                    ShopItemRow(
                        item: item,
                        searchURL: model.searchURL(for: item),
                        retailerName: model.retailerDisplayName,
                        onToggle: {
                            Task { await model.toggle(itemID: item.id) }
                        },
                        onAlreadyHave: {
                            Task { await model.alreadyHave(itemID: item.id) }
                        }
                    )
                    if item.id != group.items.last?.id {
                        Divider()
                    }
                }
            }
        }
    }
}

/// Loading placeholders for the list.
struct ShopListLoading: View {
    var body: some View {
        VStack(alignment: .leading, spacing: GeneratedTokens.Spacing.md) {
            Text("Loading your list", role: .titleMedium)
                .accessibilityAddTraits(.isHeader)
            Card {
                VStack(alignment: .leading, spacing: GeneratedTokens.Spacing.sm) {
                    Skeleton(width: 120, height: 14, label: "Loading estimate label")
                    Skeleton(width: 160, height: 36, shape: .sm, label: "Loading estimated total")
                    Skeleton(width: 200, height: 12, label: "Loading estimate basis")
                }
            }
            ForEach(0..<3, id: \.self) { index in
                Card {
                    VStack(alignment: .leading, spacing: GeneratedTokens.Spacing.sm) {
                        Skeleton(width: 140, height: 18, label: "Loading aisle \(index + 1)")
                        Skeleton(height: 16, label: "Loading item")
                        Skeleton(width: 220, height: 16, label: "Loading item detail")
                    }
                }
            }
        }
        .accessibilityElement(children: .contain)
    }
}
