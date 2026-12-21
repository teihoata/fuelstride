import FuelstrideDesign
import FuelstrideKit
import SwiftUI

/// Add one price by hand.
struct ShopManualPriceForm: View {
    let model: ShopPriceBookViewModel
    let onClose: () -> Void

    @State private var draft = ShopPriceDraft()

    var body: some View {
        Sheet("Add a price", onClose: onClose) {
            Card {
                VStack(alignment: .leading, spacing: GeneratedTokens.Spacing.md) {
                    TextField("Item name", text: $draft.name, prompt: "Rolled oats")
                    TextField("Brand (optional)", text: $draft.brand, prompt: "Harraways")
                    Picker(
                        "Retailer",
                        selection: $draft.retailer,
                        options: Retailer.allCases,
                        title: ShopRetailers.displayName
                    )
                    TextField("Store (optional)", text: $draft.storeName, prompt: "New World Victoria Park")
                    TextField("Price ($)", text: $draft.priceText, prompt: "4.50")
                    TextField("Pack size", text: $draft.packSizeText, prompt: "500")
                    Picker(
                        "Pack unit",
                        selection: Binding(
                            get: { draft.packUnit },
                            set: { draft.selectPackUnit($0) }
                        ),
                        options: ShopPackUnit.allCases
                    ) {
                        $0.title
                    }
                    Picker(
                        "Unit price basis",
                        selection: $draft.unitPriceBasis,
                        options: draft.packUnit.allowedBases,
                        title: ShopUnitPrice.shortBasisTitle
                    )
                    if let preview = draft.unitPricePreview {
                        Text("Unit price: \(preview)", role: .bodySmall, colorRole: .onSurfaceVariant)
                    }
                    TextField("Member price ($, optional)", text: $draft.memberPriceText, prompt: "4.00")
                    Switch("On special", isOn: $draft.isSpecial)
                }
            }
            if let error = model.formError {
                Banner("Check the price", message: error, kind: .error)
            }
            Button("Save price", variant: .filled, fillsWidth: true) {
                save()
            }
            .disabled(model.isSaving)
            Button("Cancel", variant: .text, fillsWidth: true) {
                onClose()
            }
        }
        .onAppear {
            model.clearFormError()
        }
    }

    private func save() {
        let current = draft
        Task {
            if await model.save(current) {
                onClose()
            }
        }
    }
}
