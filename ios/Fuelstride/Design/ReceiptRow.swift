import FuelstrideDesign
import SwiftUI

/// A line of the shopping list as a till receipt row, with a dotted leader, an optional check box
/// and an optional menu of further actions.
struct ReceiptRow: View {
    private let line: ReceiptLine
    private let showsCheckbox: Bool
    private let onTap: (() -> Void)?
    private let actions: [ReceiptAction]

    @Environment(\.scheme) private var scheme
    @Environment(\.accessibilityReduceMotion) private var reduceMotion
    @Environment(\.isDesignFrozen) private var isFrozen

    init(
        line: ReceiptLine,
        showsCheckbox: Bool = true,
        actions: [ReceiptAction] = [],
        onTap: (() -> Void)? = nil
    ) {
        self.line = line
        self.showsCheckbox = showsCheckbox
        self.actions = actions
        self.onTap = onTap
    }

    init(
        name: String,
        quantity: String,
        price: String,
        isTicked: Bool = false,
        onToggle: (() -> Void)? = nil
    ) {
        self.init(
            line: ReceiptLine(id: name, name: name, quantity: quantity, price: price, isTicked: isTicked),
            onTap: onToggle
        )
    }

    var body: some View {
        HStack(alignment: .center, spacing: GeneratedTokens.Spacing.xs) {
            mainRow
            if !actions.isEmpty {
                menu
            }
        }
        .fuelstrideSensoryFeedback(.tap, trigger: line.isTicked)
    }

    @ViewBuilder
    private var mainRow: some View {
        if let onTap {
            SwiftUI.Button(action: onTap) {
                rowContent
                    .contentShape(Rectangle())
            }
            .buttonStyle(PressedButtonStyle())
            .accessibilityLabel(spokenLabel)
            .accessibilityValue(spokenValue)
            .accessibilityAddTraits(line.isTicked ? .isSelected : [])
            .accessibilityActions { actionButtons }
        } else {
            rowContent
                .accessibilityElement(children: .ignore)
                .accessibilityLabel(spokenLabel)
                .accessibilityValue(spokenValue)
                .accessibilityActions { actionButtons }
        }
    }

    private var spokenLabel: String {
        line.spokenLabel
            ?? AccessibilityText.receiptRow(name: line.name, quantity: line.quantity, price: line.price)
    }

    private var spokenValue: String {
        line.spokenValue ?? (showsCheckbox ? AccessibilityText.receiptState(ticked: line.isTicked) : "")
    }

    private var actionButtons: some View {
        ForEach(actions) { action in
            SwiftUI.Button(action.title, role: action.role, action: action.perform)
        }
    }

    @ViewBuilder
    private var menu: some View {
        let glyph = Image(systemName: FuelstrideSymbol.more.systemName)
            .font(.system(size: 17, weight: .bold))
            .foregroundStyle(scheme.paperOnSurface)
            .frame(width: 44, height: 44)
            .contentShape(Rectangle())
        Group {
            if isFrozen {
                glyph
            } else {
                Menu {
                    actionButtons
                } label: {
                    glyph
                }
            }
        }
        .accessibilityLabel("More for \(line.name)")
    }

    private var rowContent: some View {
        ViewThatFits(in: .horizontal) {
            wideRow
            compactRow
        }
        .padding(.vertical, 4)
        .frame(maxWidth: .infinity, minHeight: 44, alignment: .leading)
    }

    private var wideRow: some View {
        HStack(alignment: .center, spacing: GeneratedTokens.Spacing.sm) {
            checkbox
            names
                .fixedSize(horizontal: true, vertical: false)
            leader(minWidth: 16)
            quantityText
                .fixedSize()
            if !line.price.isEmpty {
                priceText
                    .frame(minWidth: 56, alignment: .trailing)
                    .fixedSize()
            }
        }
    }

    /// For a name that wraps or large text. The price stays on the name's first line, the leader
    /// takes only what the name leaves, and a line with no price keeps no room for one.
    private var compactRow: some View {
        HStack(alignment: .top, spacing: GeneratedTokens.Spacing.sm) {
            checkbox
                .padding(.top, 2)
            VStack(alignment: .leading, spacing: 2) {
                if line.price.isEmpty {
                    names
                } else {
                    // The tighter gap leaves a single long word room beside the price at large text.
                    HStack(alignment: .firstTextBaseline, spacing: GeneratedTokens.Spacing.xs) {
                        names
                            .layoutPriority(1)
                        leader(minWidth: 0)
                        priceText
                            .fixedSize()
                    }
                }
                quantityText
            }
            .frame(maxWidth: .infinity, alignment: .leading)
        }
    }

    private func leader(minWidth: CGFloat) -> some View {
        DottedLeader()
            .stroke(style: StrokeStyle(lineWidth: 2, dash: [2, 4]))
            .foregroundStyle(scheme.paperRule)
            .frame(height: 2)
            .frame(minWidth: minWidth, maxWidth: .infinity)
    }

    private var names: some View {
        VStack(alignment: .leading, spacing: 0) {
            nameView
            if let detail = line.detail {
                Text(detail, role: .bodySmall, colorRole: nil)
                    .foregroundStyle(scheme.paperVariant)
            }
        }
    }

    private var quantityText: some View {
        Text(line.quantity, role: .bodySmall, colorRole: nil, monospacedDigits: true)
            .foregroundStyle(scheme.paperVariant)
    }

    private var priceText: some View {
        Text(line.price, role: .titleSmall, colorRole: nil, monospacedDigits: true)
            .foregroundStyle(line.isTicked ? scheme.paperVariant : scheme.paperOnSurface)
    }

    private var nameView: some View {
        Text(line.name, role: .titleSmall, colorRole: nil)
            .foregroundStyle(line.isTicked ? scheme.paperVariant : scheme.paperOnSurface)
            .overlay(alignment: .leading) {
                Rectangle()
                    .fill(scheme.paperVariant)
                    .frame(height: 2)
                    .scaleEffect(x: reduceMotion ? 1 : (line.isTicked ? 1 : 0), anchor: .leading)
                    .opacity(line.isTicked ? 1 : 0)
                    .animation(
                        reduceMotion ? DesignMotion.crossfade : DesignMotion.spring(.spatialBouncy),
                        value: line.isTicked
                    )
            }
    }

    @ViewBuilder
    private var checkbox: some View {
        if showsCheckbox {
            ZStack {
                RoundedRectangle(cornerRadius: 6, style: .continuous)
                    .fill(line.isTicked ? scheme.paperOnSurface : Color.clear)
                RoundedRectangle(cornerRadius: 6, style: .continuous)
                    .stroke(scheme.paperOnSurface, lineWidth: 2)
                if line.isTicked {
                    Image(systemName: FuelstrideSymbol.check.systemName)
                        .font(.system(size: 13, weight: .black))
                        .foregroundStyle(scheme.paperSurface)
                }
            }
            .frame(width: 22, height: 22)
            .accessibilityHidden(true)
        }
    }
}

/// A dotted leader between an item name and its figures.
private struct DottedLeader: Shape {
    func path(in rect: CGRect) -> Path {
        var path = Path()
        path.move(to: CGPoint(x: rect.minX, y: rect.midY))
        path.addLine(to: CGPoint(x: rect.maxX, y: rect.midY))
        return path
    }
}
