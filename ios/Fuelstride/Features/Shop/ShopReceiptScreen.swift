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
    @Environment(\.horizontalSizeClass) private var sizeClass

    var body: some View {
        Sheet("Scan receipt", onClose: onClose) {
            content
        }
        .shopToasts(notice: model.notice) {
            model.dismissNotice()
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
        ReceiptPaper {
            VStack(alignment: .leading, spacing: GeneratedTokens.Spacing.md) {
                ScallopBadge(symbol: .receipt, isFilled: true, energy: .fuel, size: 72, accessibilityLabel: "Receipt")
                    .accessibilityHidden(true)
                // Small enough that no word breaks at the largest text size.
                Text("Read a supermarket receipt", role: .titleLarge)
                    .accessibilityAddTraits(.isHeader)
                Text(
                    "Take a photo of your receipt or choose one from Photos. "
                        + "You'll check the lines before they're saved as prices.",
                    role: .bodyMedium
                )
                .foregroundStyle(scheme.paperVariant)
            }
        }
        if cameraAvailable {
            Button(variant: .filled, fillsWidth: true) {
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
        Button(
            variant: cameraAvailable ? .outlined : .filled,
            fillsWidth: true,
            accessibilityLabel: "Choose a receipt photo from Photos"
        ) {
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
                    .tint(scheme.accentColor(.fuel))
                Text("Reading the receipt", role: .headlineMedium)
            }
            Text(
                "This can take a few seconds. The lines will be ready to check.",
                role: .bodyMedium,
                colorRole: .onSurfaceVariant
            )
            ReceiptSkeleton("Loading receipt lines", rows: 5)
        }
        .accessibilityElement(children: .combine)
        .accessibilityLabel("Reading the receipt")
    }

    @ViewBuilder
    private func reviewContent(_ lines: [ShopReceiptLine]) -> some View {
        Text("Check the lines", role: .headlineMedium)
            .accessibilityAddTraits(.isHeader)
        Text(
            "\(model.includedCount) of \(lines.count) selected. Edit anything the receipt reader got wrong.",
            role: .bodyMedium,
            colorRole: .onSurfaceVariant
        )
        // Beside what was understood where there is room, above it on a phone.
        if sizeClass == .regular {
            HStack(alignment: .top, spacing: GeneratedTokens.Spacing.lg) {
                scannedReceipt(lines)
                VStack(alignment: .leading, spacing: GeneratedTokens.Spacing.md) {
                    editors(lines)
                }
            }
        } else {
            scannedReceipt(lines)
            editors(lines)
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

    private func scannedReceipt(_ lines: [ShopReceiptLine]) -> some View {
        ReceiptList(
            headerLeading: "Your receipt",
            headerTrailing: lines.first.map { ShopRetailers.displayName($0.retailer) },
            sections: [
                ReceiptSection(
                    id: "scanned",
                    title: "Read from the photo",
                    lines: lines.map { line in
                        let pack = "\(ShopFormat.amount(line.packSize)) \(line.packUnit)"
                        let price = ShopFormat.money(line.priceCents)
                        return ReceiptLine(
                            id: line.id,
                            name: line.name,
                            quantity: pack,
                            price: price,
                            isTicked: !line.isIncluded,
                            spokenValue: line.isIncluded ? "Included" : "Skipped"
                        )
                    }
                )
            ],
            showsCheckboxes: false
        )
    }

    private func editors(_ lines: [ShopReceiptLine]) -> some View {
        ForEach(lines) { line in
            ShopReceiptLineEditor(
                line: line,
                onToggle: { model.toggleLine(id: line.id) },
                onRemove: { model.removeLine(id: line.id) },
                onChange: { updated in model.replaceLine(updated) }
            )
        }
    }

    private func savedContent(_ count: Int) -> some View {
        VStack(alignment: .leading, spacing: GeneratedTokens.Spacing.md) {
            ScallopBadge(symbol: .check, isFilled: true, energy: .fuel, size: 96, accessibilityLabel: "Saved")
            Statement(count == 1 ? "Saved 1 price." : "Saved \(count) prices.")
            Text("Your price book now uses them for estimates.", role: .bodyLarge, colorRole: .onSurfaceVariant)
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
