import FuelstrideDesign
import SwiftUI

/// A paper shape with round scalloped perforation notches along its top and bottom edges.
struct PerforatedPaperShape: Shape {
    var notchRadius: CGFloat = 7
    var pitch: CGFloat = 19

    func path(in rect: CGRect) -> Path {
        var path = Path()
        let radius = min(notchRadius, max(rect.width, rect.height) / 4)
        let step = max(pitch, radius * 2.5)
        let handle = radius * 4 / 3
        path.move(to: CGPoint(x: rect.minX, y: rect.minY))
        var cursorX = rect.minX + step / 2
        while cursorX < rect.maxX {
            path.addLine(to: CGPoint(x: max(cursorX - radius, rect.minX), y: rect.minY))
            path.addCurve(
                to: CGPoint(x: min(cursorX + radius, rect.maxX), y: rect.minY),
                control1: CGPoint(x: cursorX - radius, y: rect.minY + handle),
                control2: CGPoint(x: cursorX + radius, y: rect.minY + handle)
            )
            cursorX += step
        }
        path.addLine(to: CGPoint(x: rect.maxX, y: rect.minY))
        path.addLine(to: CGPoint(x: rect.maxX, y: rect.maxY))
        cursorX = rect.maxX - step / 2
        while cursorX > rect.minX {
            path.addLine(to: CGPoint(x: min(cursorX + radius, rect.maxX), y: rect.maxY))
            path.addCurve(
                to: CGPoint(x: max(cursorX - radius, rect.minX), y: rect.maxY),
                control1: CGPoint(x: cursorX + radius, y: rect.maxY - handle),
                control2: CGPoint(x: cursorX - radius, y: rect.maxY - handle)
            )
            cursorX -= step
        }
        path.addLine(to: CGPoint(x: rect.minX, y: rect.maxY))
        path.closeSubpath()
        return path
    }
}

/// One item on a receipt list.
struct ReceiptLine: Identifiable, Equatable, Sendable {
    let id: String
    let name: String
    let quantity: String
    let price: String
    let isTicked: Bool

    init(id: String, name: String, quantity: String, price: String, isTicked: Bool = false) {
        self.id = id
        self.name = name
        self.quantity = quantity
        self.price = price
        self.isTicked = isTicked
    }
}

/// One aisle group on a receipt list.
struct ReceiptSection: Identifiable, Equatable, Sendable {
    let id: String
    let title: String
    let aisle: DesignAisle?
    let lines: [ReceiptLine]

    init(id: String, title: String, aisle: DesignAisle? = nil, lines: [ReceiptLine]) {
        self.id = id
        self.title = title
        self.aisle = aisle
        self.lines = lines
    }
}

/// A small aisle tab in the aisle's fixed colour.
struct AisleTab: View {
    private let title: String
    private let aisle: DesignAisle

    @Environment(\.scheme) private var scheme

    init(_ title: String, aisle: DesignAisle) {
        self.title = title
        self.aisle = aisle
    }

    var body: some View {
        Text(title, role: .eyebrow, colorRole: nil)
            .foregroundStyle(scheme.aisleLabelColor(aisle))
            .padding(.horizontal, GeneratedTokens.Spacing.sm + 2)
            .padding(.vertical, 3)
            .background(scheme.aisleColor(aisle), in: ShapeScale.xs.roundedRectangle)
            .accessibilityElement(children: .ignore)
            .accessibilityLabel(title)
            .accessibilityAddTraits(.isHeader)
    }
}

/// A line of the shopping list as a till receipt row, with a check box and dotted leader.
struct ReceiptRow: View {
    private let name: String
    private let quantity: String
    private let price: String
    private let isTicked: Bool
    private let showsCheckbox: Bool
    private let onToggle: (() -> Void)?

    @Environment(\.scheme) private var scheme
    @Environment(\.accessibilityReduceMotion) private var reduceMotion

    init(
        name: String,
        quantity: String,
        price: String,
        isTicked: Bool = false,
        showsCheckbox: Bool = true,
        onToggle: (() -> Void)? = nil
    ) {
        self.showsCheckbox = showsCheckbox
        self.name = name
        self.quantity = quantity
        self.price = price
        self.isTicked = isTicked
        self.onToggle = onToggle
    }

    var body: some View {
        Group {
            if let onToggle {
                SwiftUI.Button(action: onToggle) {
                    rowContent
                }
                .buttonStyle(PressedButtonStyle())
                .accessibilityAddTraits(isTicked ? .isSelected : [])
            } else {
                rowContent
            }
        }
        .accessibilityElement(children: .ignore)
        .accessibilityLabel(AccessibilityText.receiptRow(name: name, quantity: quantity, price: price))
        .accessibilityValue(showsCheckbox ? AccessibilityText.receiptState(ticked: isTicked) : "")
        .fuelstrideSensoryFeedback(.tap, trigger: isTicked)
    }

    private var rowContent: some View {
        ViewThatFits(in: .horizontal) {
            wideRow
            compactRow
        }
        .padding(.vertical, 4)
        .frame(minHeight: 44, alignment: .leading)
    }

    private var wideRow: some View {
        HStack(alignment: .center, spacing: GeneratedTokens.Spacing.sm) {
            if showsCheckbox {
                checkbox
            }
            nameView
                .fixedSize(horizontal: true, vertical: false)
            DottedLeader()
                .stroke(style: StrokeStyle(lineWidth: 2, dash: [2, 4]))
                .foregroundStyle(scheme.paperRule)
                .frame(height: 2)
                .frame(minWidth: 16, maxWidth: .infinity)
            Text(quantity, role: .bodySmall, colorRole: nil, monospacedDigits: true)
                .foregroundStyle(scheme.paperVariant)
                .fixedSize()
            if !price.isEmpty {
                Text(price, role: .titleSmall, colorRole: nil, monospacedDigits: true)
                    .foregroundStyle(scheme.paperOnSurface)
                    .frame(minWidth: 56, alignment: .trailing)
                    .fixedSize()
            }
        }
    }

    private var compactRow: some View {
        HStack(alignment: .top, spacing: GeneratedTokens.Spacing.sm) {
            if showsCheckbox {
                checkbox
                    .padding(.top, 2)
            }
            VStack(alignment: .leading, spacing: 2) {
                nameView
                HStack(spacing: GeneratedTokens.Spacing.sm) {
                    Text(quantity, role: .bodySmall, colorRole: nil, monospacedDigits: true)
                        .foregroundStyle(scheme.paperVariant)
                    Spacer(minLength: GeneratedTokens.Spacing.sm)
                    Text(price, role: .titleSmall, colorRole: nil, monospacedDigits: true)
                        .foregroundStyle(scheme.paperOnSurface)
                }
            }
        }
    }

    private var nameView: some View {
        Text(name, role: .titleSmall, colorRole: nil)
            .foregroundStyle(isTicked ? scheme.paperVariant : scheme.paperOnSurface)
            .overlay(alignment: .leading) {
                Rectangle()
                    .fill(scheme.paperVariant)
                    .frame(height: 2)
                    .scaleEffect(x: reduceMotion ? 1 : (isTicked ? 1 : 0), anchor: .leading)
                    .opacity(isTicked ? 1 : 0)
                    .animation(
                        reduceMotion ? DesignMotion.crossfade : DesignMotion.spring(.spatialBouncy),
                        value: isTicked
                    )
            }
    }

    private var checkbox: some View {
        ZStack {
            RoundedRectangle(cornerRadius: 6, style: .continuous)
                .fill(isTicked ? scheme.paperOnSurface : Color.clear)
            RoundedRectangle(cornerRadius: 6, style: .continuous)
                .stroke(scheme.paperOnSurface, lineWidth: 2)
            if isTicked {
                Image(systemName: FuelstrideSymbol.check.systemName)
                    .font(.system(size: 13, weight: .black))
                    .foregroundStyle(scheme.paperSurface)
            }
        }
        .frame(width: 22, height: 22)
        .accessibilityHidden(true)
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

/// The shopping list as a till receipt: a paper-toned card with perforated top and bottom edges,
/// aisle tabs in aisle colours, dotted leaders and tabular figures.
struct ReceiptList: View {
    private let headerLeading: String?
    private let headerTrailing: String?
    private let sections: [ReceiptSection]
    private let showsCheckboxes: Bool
    private let onToggle: ((String) -> Void)?

    @Environment(\.scheme) private var scheme

    init(
        headerLeading: String? = nil,
        headerTrailing: String? = nil,
        sections: [ReceiptSection],
        showsCheckboxes: Bool = true,
        onToggle: ((String) -> Void)? = nil
    ) {
        self.showsCheckboxes = showsCheckboxes
        self.headerLeading = headerLeading
        self.headerTrailing = headerTrailing
        self.sections = sections
        self.onToggle = onToggle
    }

    var body: some View {
        VStack(alignment: .leading, spacing: 0) {
            if headerLeading != nil || headerTrailing != nil {
                header
                    .padding(.bottom, GeneratedTokens.Spacing.sm)
            }
            ForEach(sections) { section in
                sectionHeading(section)
                ForEach(section.lines) { line in
                    ReceiptRow(
                        name: line.name,
                        quantity: line.quantity,
                        price: line.price,
                        isTicked: line.isTicked,
                        showsCheckbox: showsCheckboxes,
                        onToggle: onToggle.map { toggle in { toggle(line.id) } }
                    )
                }
            }
        }
        .padding(.horizontal, 18)
        .padding(.vertical, 22)
        .background(scheme.paperSurface, in: PerforatedPaperShape())
        .overlay {
            if !scheme.isDark {
                PerforatedPaperShape()
                    .stroke(scheme.paperRule, lineWidth: 1)
            }
        }
        .foregroundStyle(scheme.paperOnSurface)
        .accessibilityElement(children: .contain)
        .fuelstrideSensoryFeedback(.success, trigger: allTicked) { oldValue, newValue in
            !oldValue && newValue
        }
    }

    private var header: some View {
        ViewThatFits(in: .horizontal) {
            HStack {
                headerLeadingText
                Spacer(minLength: GeneratedTokens.Spacing.sm)
                headerTrailingText
            }
            VStack(alignment: .leading, spacing: GeneratedTokens.Spacing.xs) {
                headerLeadingText
                headerTrailingText
            }
        }
    }

    @ViewBuilder
    private var headerLeadingText: some View {
        if let headerLeading {
            Text(headerLeading, role: .eyebrow, colorRole: nil)
                .foregroundStyle(scheme.paperOnSurface)
        }
    }

    @ViewBuilder
    private var headerTrailingText: some View {
        if let headerTrailing {
            Text(headerTrailing, role: .eyebrow, colorRole: nil)
                .foregroundStyle(scheme.paperVariant)
        }
    }

    @ViewBuilder
    private func sectionHeading(_ section: ReceiptSection) -> some View {
        Group {
            if let aisle = section.aisle {
                AisleTab(section.title, aisle: aisle)
            } else {
                Text(section.title, role: .eyebrow, colorRole: nil)
                    .foregroundStyle(scheme.paperVariant)
            }
        }
        .padding(.top, GeneratedTokens.Spacing.md)
        .padding(.bottom, GeneratedTokens.Spacing.xs)
    }

    private var allTicked: Bool {
        let lines = sections.flatMap(\.lines)
        return !lines.isEmpty && lines.allSatisfy(\.isTicked)
    }
}

/// The running total in `heroSmall` that counts when it changes.
struct TillTotal: View {
    private let cents: Int
    private let label: String
    private let colorRole: ColorRole?

    @Environment(\.scheme) private var scheme
    @Environment(\.isOnFieldContent) private var isOnField

    init(cents: Int, label: String, colorRole: ColorRole? = nil) {
        self.cents = cents
        self.label = label
        self.colorRole = colorRole
    }

    var body: some View {
        VStack(alignment: .leading, spacing: 2) {
            Text(label, role: .eyebrow, colorRole: colorRole)
            RollingNumber(
                value: Double(cents) / 100,
                format: { RollingNumbers.dollars(cents: Int(($0 * 100).rounded())) },
                role: .heroSmall,
                colorRole: colorRole
            )
        }
        .foregroundStyle(scheme.inkColor(colorRole, onField: isOnField && colorRole == nil))
        .accessibilityElement(children: .ignore)
        .accessibilityLabel(label)
        .accessibilityValue(AccessibilityText.tillTotal(cents: cents))
    }
}
