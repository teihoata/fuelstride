import FuelstrideDesign
import FuelstrideKit
import SwiftUI

/// One receipt line in the review step, with local text fields for editing.
struct ShopReceiptLineEditor: View {
    let line: ShopReceiptLine
    let onToggle: () -> Void
    let onRemove: () -> Void
    let onChange: (ShopReceiptLine) -> Void

    @State private var name: String
    @State private var priceText: String
    @State private var packSizeText: String

    @Environment(\.scheme) private var scheme

    init(
        line: ShopReceiptLine,
        onToggle: @escaping () -> Void,
        onRemove: @escaping () -> Void,
        onChange: @escaping (ShopReceiptLine) -> Void
    ) {
        self.line = line
        self.onToggle = onToggle
        self.onRemove = onRemove
        self.onChange = onChange
        _name = State(initialValue: line.name)
        _priceText = State(initialValue: ShopParsing.editablePrice(line.priceCents))
        _packSizeText = State(initialValue: ShopFormat.amount(line.packSize))
    }

    var body: some View {
        Card {
            VStack(alignment: .leading, spacing: GeneratedTokens.Spacing.md) {
                header
                TextField("Item name", text: $name)
                    .onChange(of: name) { _, value in
                        push(name: value)
                    }
                TextField("Price ($)", text: $priceText)
                    .onChange(of: priceText) { _, value in
                        push(priceText: value)
                    }
                TextField("Pack size", text: $packSizeText)
                    .onChange(of: packSizeText) { _, value in
                        push(packSizeText: value)
                    }
                Text(
                    "\(ShopFormat.pack(line.packSize, unit: line.packUnit)) · "
                        + "\(ShopFormat.money(line.unitPriceCents)) per "
                        + ShopUnitPrice.shortBasisTitle(line.unitPriceBasis),
                    role: .bodySmall,
                    colorRole: .onSurfaceVariant
                )
                Picker(
                    "Retailer",
                    selection: Binding(
                        get: { line.retailer },
                        set: { retailer in
                            var updated = currentLine()
                            updated.retailer = retailer
                            onChange(updated)
                        }
                    ),
                    options: Retailer.allCases,
                    title: ShopRetailers.displayName
                )
                Switch(
                    "On special",
                    isOn: Binding(
                        get: { line.isSpecial },
                        set: { isSpecial in
                            var updated = currentLine()
                            updated.isSpecial = isSpecial
                            onChange(updated)
                        }
                    )
                )
            }
        }
    }

    private var header: some View {
        HStack(spacing: GeneratedTokens.Spacing.sm) {
            SwiftUI.Button(action: onToggle) {
                ZStack {
                    Circle()
                        .stroke(
                            line.isIncluded ? scheme.accentColor(.fuel) : scheme.color(.outline),
                            lineWidth: 2
                        )
                        .frame(width: 24, height: 24)
                    if line.isIncluded {
                        Circle()
                            .fill(scheme.containerColor(.fuel))
                            .frame(width: 24, height: 24)
                        Icon(.check, size: 14, colorRole: .onTertiaryContainer)
                    }
                }
                .frame(width: 44, height: 44)
            }
            .buttonStyle(PressedButtonStyle())
            .accessibilityLabel(line.isIncluded ? "Skip \(line.name)" : "Include \(line.name)")
            .accessibilityValue(line.isIncluded ? "Included" : "Skipped")
            Text(line.isIncluded ? "Save this line" : "Skipped", role: .labelLarge)
            Spacer(minLength: GeneratedTokens.Spacing.sm)
            IconButton(.delete, accessibilityLabel: "Remove \(line.name)", action: onRemove)
        }
    }

    private func currentLine() -> ShopReceiptLine {
        var updated = line
        let trimmedName = name.trimmingCharacters(in: .whitespacesAndNewlines)
        if !trimmedName.isEmpty {
            updated.name = trimmedName
        }
        if let cents = ShopParsing.cents(fromText: priceText) {
            updated.priceCents = cents
        }
        if let size = ShopParsing.decimal(packSizeText), size > 0 {
            updated.packSize = size
        }
        recalculateUnitPrice(&updated)
        return updated
    }

    private func push(name value: String) {
        let trimmed = value.trimmingCharacters(in: .whitespacesAndNewlines)
        guard !trimmed.isEmpty else { return }
        var updated = currentLine()
        updated.name = trimmed
        onChange(updated)
    }

    private func push(priceText value: String) {
        guard let cents = ShopParsing.cents(fromText: value) else { return }
        var updated = currentLine()
        updated.priceCents = cents
        recalculateUnitPrice(&updated)
        onChange(updated)
    }

    private func push(packSizeText value: String) {
        guard let size = ShopParsing.decimal(value), size > 0 else { return }
        var updated = currentLine()
        updated.packSize = size
        recalculateUnitPrice(&updated)
        onChange(updated)
    }

    private func recalculateUnitPrice(_ line: inout ShopReceiptLine) {
        if let computed = ShopUnitPrice.calculate(
            priceCents: line.priceCents,
            packSize: line.packSize,
            packUnit: line.packUnit,
            preferredBasis: line.unitPriceBasis
        ) {
            line.unitPriceCents = computed.cents
            line.unitPriceBasis = computed.basis
        } else if let computed = ShopUnitPrice.calculate(
            priceCents: line.priceCents,
            packSize: line.packSize,
            packUnit: line.packUnit
        ) {
            line.unitPriceCents = computed.cents
            line.unitPriceBasis = computed.basis
        }
    }
}
