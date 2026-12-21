import FuelstrideDesign
import FuelstrideKit
import SwiftUI

/// Add or edit one pantry item.
struct ShopPantryForm: View {
    let model: ShopPantryViewModel
    let item: ShopPantryItem?
    let onClose: () -> Void

    @State private var name: String
    @State private var quantityText: String
    @State private var unit: QuantityUnit
    @State private var hasExpiry: Bool
    @State private var expiryDate: Date

    init(model: ShopPantryViewModel, item: ShopPantryItem?, onClose: @escaping () -> Void) {
        self.model = model
        self.item = item
        self.onClose = onClose
        _name = State(initialValue: item?.name ?? "")
        _quantityText = State(initialValue: item.map { ShopFormat.amount($0.quantity) } ?? "1")
        _unit = State(initialValue: item?.unit ?? .gram)
        let expiry = item?.expiresOn.flatMap(ShopFormat.date(fromLocalDate:))
        _hasExpiry = State(initialValue: expiry != nil)
        _expiryDate = State(initialValue: expiry ?? Date())
    }

    var body: some View {
        Sheet(item == nil ? "Add pantry item" : "Edit pantry item", onClose: onClose) {
            Card {
                VStack(alignment: .leading, spacing: GeneratedTokens.Spacing.md) {
                    TextField("Name", text: $name, prompt: "Rolled oats")
                    TextField("Quantity", text: $quantityText, prompt: "1")
                    Picker(
                        "Unit",
                        selection: $unit,
                        options: QuantityUnit.allCases,
                        title: ShopFormat.unitTitle
                    )
                    Switch("Has an expiry date", isOn: $hasExpiry)
                    if hasExpiry {
                        DatePicker("Expires on", selection: $expiryDate)
                    }
                }
            }
            if let error = model.formError {
                Banner("Check the item", message: error, kind: .error)
            }
            Button("Save", variant: .filled, fillsWidth: true) {
                save()
            }
            Button("Cancel", variant: .text, fillsWidth: true) {
                onClose()
            }
        }
    }

    private func save() {
        let expiry = hasExpiry ? ShopFormat.localDate(from: expiryDate) : nil
        Task {
            let saved: Bool
            if let item {
                saved = await model.update(
                    id: item.id,
                    name: name,
                    quantityText: quantityText,
                    unit: unit,
                    expiresOn: expiry
                )
            } else {
                saved = await model.add(
                    name: name,
                    quantityText: quantityText,
                    unit: unit,
                    expiresOn: expiry
                )
            }
            if saved {
                onClose()
            }
        }
    }
}
