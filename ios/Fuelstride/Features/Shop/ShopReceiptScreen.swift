import FuelstrideDesign
import FuelstrideKit
import PhotosUI
import SwiftUI
import UIKit

/// Scan a receipt with the camera or photo library, then review and save the lines.
struct ShopReceiptScreen: View {
    let model: ShopReceiptViewModel
    let onClose: () -> Void

    @State private var selectedPhoto: PhotosPickerItem?
    @State private var showingPhotoPicker = false
    @State private var activeSheet: ShopReceiptSheet?
    @Environment(\.scheme) private var scheme

    var body: some View {
        Sheet("Scan receipt", onClose: onClose) {
            content
        }
        .sheet(item: $activeSheet) { sheet in
            switch sheet {
            case .camera:
                ShopCameraPicker(
                    onImage: { data in
                        activeSheet = nil
                        Task { await model.submitImage(data) }
                    },
                    onCancel: { activeSheet = nil }
                )
                .ignoresSafeArea()
            case .aiKey:
                SettingsAiKeySheet()
            }
        }
        .photosPicker(isPresented: $showingPhotoPicker, selection: $selectedPhoto, matching: .images)
        .onChange(of: selectedPhoto) { _, newItem in
            guard let newItem else { return }
            selectedPhoto = nil
            Task {
                if let data = try? await newItem.loadTransferable(type: Data.self) {
                    await model.submitImage(data)
                } else {
                    model.reportPhotoReadFailure()
                }
            }
        }
    }

    @ViewBuilder
    private var content: some View {
        switch model.state {
        case .idle:
            idleContent
        case .processing:
            processingContent
        case .review(let lines):
            reviewContent(lines)
        case .empty:
            EmptyState(
                title: "No lines read",
                message: "No grocery lines were read from that receipt. Try a clearer photo in good light.",
                systemImage: .receipt,
                actionTitle: "Try again"
            ) {
                model.reset()
            }
        case .saved(let count):
            savedContent(count)
        case .error(let failure):
            if failure == .unavailable {
                VStack(spacing: GeneratedTokens.Spacing.md) {
                    EmptyState(
                        title: failure.title,
                        message: failure.message,
                        systemImage: .receipt
                    )
                    EnergyFilledButton(title: "Connect an AI", energy: .fuel) {
                        activeSheet = .aiKey
                    }
                    EnergyTextButton(title: "Try again", energy: .fuel) {
                        model.reset()
                    }
                }
                .energy(.fuel)
            } else {
                ErrorState(
                    title: failure.title,
                    message: failure.message,
                    systemImage: failure == .offline ? .warning : .error,
                    retryTitle: "Try again"
                ) {
                    model.reset()
                }
            }
        }
    }

    @ViewBuilder
    private var idleContent: some View {
        if let notice = model.notice {
            ShopNoticeView(notice: notice) {
                model.dismissNotice()
            }
        }
        Card {
            VStack(alignment: .leading, spacing: GeneratedTokens.Spacing.sm) {
                Text("Read a supermarket receipt", role: .titleMedium)
                Text(
                    "Take a photo of your receipt or choose one from Photos. "
                        + "You'll check the lines before they're saved as prices.",
                    role: .bodyMedium,
                    colorRole: .onSurfaceVariant
                )
            }
        }
        if cameraAvailable {
            Button(variant: .tonal, fillsWidth: true) {
                activeSheet = .camera
            } label: {
                HStack(spacing: GeneratedTokens.Spacing.xs) {
                    Icon(.camera, size: 18)
                    Text("Take photo", role: .labelLarge)
                }
            }
        } else {
            Banner(
                "Camera isn't available here",
                message: "Choose a receipt photo from Photos instead.",
                kind: .info
            )
        }
        Button(variant: .outlined, fillsWidth: true, accessibilityLabel: "Choose a receipt photo from Photos") {
            showingPhotoPicker = true
        } label: {
            HStack(spacing: GeneratedTokens.Spacing.xs) {
                Icon(.photoLibrary, size: 18)
                Text("Choose from Photos", role: .labelLarge)
            }
        }
    }

    private var processingContent: some View {
        VStack(alignment: .leading, spacing: GeneratedTokens.Spacing.md) {
            HStack(spacing: GeneratedTokens.Spacing.md) {
                ProgressView()
                    .tint(scheme.color(.primary))
                Text("Reading the receipt", role: .titleMedium)
            }
            Text(
                "This can take a few seconds. The lines will be ready to check.",
                role: .bodyMedium,
                colorRole: .onSurfaceVariant
            )
            Card {
                VStack(alignment: .leading, spacing: GeneratedTokens.Spacing.sm) {
                    Skeleton(width: 160, height: 18, label: "Loading receipt line")
                    Skeleton(width: 210, height: 14, label: "Loading receipt detail")
                    Skeleton(width: 120, height: 14, label: "Loading receipt price")
                }
            }
        }
        .accessibilityElement(children: .combine)
        .accessibilityLabel("Reading the receipt")
    }

    @ViewBuilder
    private func reviewContent(_ lines: [ShopReceiptLine]) -> some View {
        if let notice = model.notice {
            ShopNoticeView(notice: notice) {
                model.dismissNotice()
            }
        }
        Text("Check the lines", role: .titleLarge)
            .accessibilityAddTraits(.isHeader)
        Text(
            "\(model.includedCount) of \(lines.count) selected. Edit anything the receipt reader got wrong.",
            role: .bodyMedium,
            colorRole: .onSurfaceVariant
        )
        ForEach(lines) { line in
            ShopReceiptLineEditor(
                line: line,
                onToggle: { model.toggleLine(id: line.id) },
                onRemove: { model.removeLine(id: line.id) },
                onChange: { updated in model.replaceLine(updated) }
            )
        }
        Button(variant: .filled, fillsWidth: true) {
            Task { await model.save() }
        } label: {
            Text(saveTitle, role: .labelLarge)
        }
        .disabled(model.isSaving || model.includedCount == 0)
        Button("Scan another receipt", variant: .text, fillsWidth: true) {
            model.reset()
        }
        .disabled(model.isSaving)
    }

    private func savedContent(_ count: Int) -> some View {
        VStack(alignment: .leading, spacing: GeneratedTokens.Spacing.md) {
            Banner(
                count == 1 ? "Saved 1 price" : "Saved \(count) prices",
                message: "Your price book now uses them for estimates.",
                kind: .success
            )
            Button("Done", variant: .filled, fillsWidth: true) {
                onClose()
            }
            Button("Scan another receipt", variant: .text, fillsWidth: true) {
                model.reset()
            }
        }
    }

    private var saveTitle: String {
        let count = model.includedCount
        if model.isSaving {
            return "Saving…"
        }
        return count == 1 ? "Save 1 price" : "Save \(count) prices"
    }

    private var cameraAvailable: Bool {
        UIImagePickerController.isSourceTypeAvailable(.camera)
    }
}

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
                    "\(ShopFormat.amount(line.packSize)) \(line.packUnit) · "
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
                            scheme.color(line.isIncluded ? .primary : .outline),
                            lineWidth: 2
                        )
                        .frame(width: 24, height: 24)
                    if line.isIncluded {
                        Circle()
                            .fill(scheme.color(.primary))
                            .frame(width: 24, height: 24)
                        Icon(.check, size: 14, colorRole: .onPrimary)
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
