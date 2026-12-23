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
            case .content(let items, _):
                Text(itemCountTitle(items.count), role: .headlineMedium)
                    .accessibilityAddTraits(.isHeader)
                pantryReceipt(items)
            }
        }
        .shopToasts(
            notice: model.notice,
            failure: model.refreshFailure,
            onRetry: { Task { await model.load() } },
            onDismiss: { model.dismissNotice() }
        )
        .navigationTitle("Pantry")
        .toolbar {
            ToolbarItem(placement: .topBarTrailing) {
                SwiftUI.Button(action: openAdd) {
                    Icon(.add, accessibilityLabel: "Add pantry item", colorRole: .tertiary)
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

    private func pantryReceipt(_ items: [ShopPantryItem]) -> some View {
        ReceiptList(
            headerLeading: "Fuelstride",
            headerTrailing: "At home",
            sections: [ReceiptSection(id: "pantry", title: "Pantry", aisle: .pantry, lines: items.map(line))],
            showsCheckboxes: false,
            onToggle: { id in
                if let item = items.first(where: { $0.id == id }) {
                    openEdit(item)
                }
            },
            actions: { id in
                guard let item = items.first(where: { $0.id == id }) else { return [] }
                return [
                    ReceiptAction("Edit \(item.name)", symbol: .edit) { openEdit(item) },
                    ReceiptAction("Remove \(item.name)", symbol: .delete, role: .destructive) { itemToDelete = item }
                ]
            }
        )
    }

    private func line(_ item: ShopPantryItem) -> ReceiptLine {
        let quantity = ShopFormat.quantity(item.quantity, unit: item.unit)
        let bestBefore = item.expiresOn.map { "Best before \(ShopFormat.date($0))" }
        return ReceiptLine(
            id: item.id,
            name: item.name,
            quantity: quantity,
            price: "",
            detail: bestBefore,
            spokenLabel: item.name,
            spokenValue: [quantity, bestBefore].compactMap { $0 }.joined(separator: ", ")
        )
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

/// Loading placeholders for the pantry.
struct ShopPantryLoading: View {
    var body: some View {
        VStack(alignment: .leading, spacing: GeneratedTokens.Spacing.md) {
            Text("Loading your pantry", role: .headlineMedium)
                .accessibilityAddTraits(.isHeader)
            ReceiptSkeleton("Loading pantry items", rows: 4)
        }
        .accessibilityElement(children: .contain)
    }
}
