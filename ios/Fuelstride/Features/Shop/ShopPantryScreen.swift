import FuelstrideDesign
import SwiftUI

private struct PantryFormSheetItem: Identifiable {
    let id = UUID()
    let item: ShopPantryItem?
}

/// The pantry: what is already at home, so grocery lists leave it out.
struct ShopPantryScreen: View {
    let model: ShopPantryViewModel
    var autoLoad = true

    @State private var formSheet: PantryFormSheetItem?
    @State private var itemToDelete: ShopPantryItem?
    @State private var deleteConfirmTrigger = 0

    var body: some View {
        Screen {
            if let notice = model.notice {
                ShopNoticeView(notice: notice) {
                    model.dismissNotice()
                }
            }
            switch model.state {
            case .loading:
                ShopPantryLoading()
            case .error(let error):
                ErrorState(
                    title: error.title,
                    message: error.message,
                    systemImage: error == .offline ? .warning : .error
                ) {
                    Task { await model.load() }
                }
            case .empty:
                EmptyState(
                    title: "Your pantry is empty",
                    message: "Add what you already have so grocery lists leave it out.",
                    systemImage: .pantry,
                    actionTitle: "Add item"
                ) {
                    openAdd()
                }
            case .content(let items, let isStale):
                if isStale {
                    Banner(
                        "Showing saved pantry",
                        message: "Connect to refresh.",
                        kind: .warning
                    )
                }
                Text(itemCountTitle(items.count), role: .titleMedium)
                    .accessibilityAddTraits(.isHeader)
                ListGroup {
                    ForEach(items) { item in
                        ShopPantryRow(
                            item: item,
                            onEdit: { openEdit(item) },
                            onDelete: { itemToDelete = item }
                        )
                        if item.id != items.last?.id {
                            Divider()
                        }
                    }
                }
            }
        }
        .navigationTitle("Pantry")
        .toolbar {
            ToolbarItem(placement: .topBarTrailing) {
                SwiftUI.Button(action: openAdd) {
                    Icon(.add, accessibilityLabel: "Add pantry item")
                        .frame(width: 44, height: 44)
                }
            }
        }
        .task {
            if autoLoad {
                await model.load()
            }
        }
        .sheet(item: $formSheet) { sheet in
            ShopPantryForm(model: model, item: sheet.item) {
                formSheet = nil
            }
        }
        .confirmationDialog(
            itemToDelete.map { "Remove \($0.name)?" } ?? "Remove item?",
            isPresented: Binding(
                get: { itemToDelete != nil },
                set: { presented in
                    if !presented {
                        itemToDelete = nil
                    }
                }
            ),
            titleVisibility: .visible
        ) {
            SwiftUI.Button("Remove", role: .destructive) {
                guard let item = itemToDelete else { return }
                deleteConfirmTrigger += 1
                itemToDelete = nil
                Task { _ = await model.remove(id: item.id) }
            }
            SwiftUI.Button("Cancel", role: .cancel) {
                itemToDelete = nil
            }
        } message: {
            SwiftUI.Text("It will no longer be left off your grocery lists.")
        }
        .fuelstrideSensoryFeedback(.warning, trigger: deleteConfirmTrigger)
    }

    private func itemCountTitle(_ count: Int) -> String {
        count == 1 ? "1 item in your pantry" : "\(count) items in your pantry"
    }

    private func openAdd() {
        model.clearFormError()
        formSheet = PantryFormSheetItem(item: nil)
    }

    private func openEdit(_ item: ShopPantryItem) {
        model.clearFormError()
        formSheet = PantryFormSheetItem(item: item)
    }
}

/// One pantry row with edit and delete actions.
struct ShopPantryRow: View {
    let item: ShopPantryItem
    let onEdit: () -> Void
    let onDelete: () -> Void

    @Environment(\.scheme) private var scheme

    var body: some View {
        HStack(alignment: .top, spacing: GeneratedTokens.Spacing.md) {
            Icon(.pantry, size: 20, colorRole: .onSurfaceVariant)
            VStack(alignment: .leading, spacing: 2) {
                Text(item.name, role: .bodyLarge)
                Text(subtitle, role: .bodySmall, colorRole: .onSurfaceVariant)
            }
            Spacer(minLength: GeneratedTokens.Spacing.sm)
            HStack(spacing: 0) {
                IconButton(.edit, accessibilityLabel: "Edit \(item.name)", action: onEdit)
                IconButton(.delete, accessibilityLabel: "Remove \(item.name)", action: onDelete)
            }
        }
        .padding(.horizontal, GeneratedTokens.Spacing.cardPadding)
        .padding(.vertical, GeneratedTokens.Spacing.sm)
        .frame(minHeight: 44)
        .foregroundStyle(scheme.color(.onSurface))
    }

    private var subtitle: String {
        let quantity = ShopFormat.quantity(item.quantity, unit: item.unit)
        guard let expiresOn = item.expiresOn else { return quantity }
        return "\(quantity) · Best before \(ShopFormat.date(expiresOn))"
    }
}

/// Loading placeholders for the pantry.
struct ShopPantryLoading: View {
    var body: some View {
        VStack(alignment: .leading, spacing: GeneratedTokens.Spacing.md) {
            Text("Loading your pantry", role: .titleMedium)
                .accessibilityAddTraits(.isHeader)
            ForEach(0..<3, id: \.self) { _ in
                Card {
                    VStack(alignment: .leading, spacing: GeneratedTokens.Spacing.sm) {
                        Skeleton(width: 140, height: 18, label: "Loading pantry item")
                        Skeleton(width: 200, height: 14, label: "Loading pantry detail")
                    }
                }
            }
        }
        .accessibilityElement(children: .contain)
    }
}
