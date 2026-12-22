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
    /// A second, smaller line under the name.
    let detail: String?
    /// Replaces the default "name, quantity, price" VoiceOver label.
    let spokenLabel: String?
    /// Replaces the default ticked state VoiceOver value.
    let spokenValue: String?

    init(
        id: String,
        name: String,
        quantity: String,
        price: String,
        isTicked: Bool = false,
        detail: String? = nil,
        spokenLabel: String? = nil,
        spokenValue: String? = nil
    ) {
        self.id = id
        self.name = name
        self.quantity = quantity
        self.price = price
        self.isTicked = isTicked
        self.detail = detail
        self.spokenLabel = spokenLabel
        self.spokenValue = spokenValue
    }
}

/// Something that can be done with one receipt line, offered in its menu and to VoiceOver.
struct ReceiptAction: Identifiable {
    let title: String
    let symbol: FuelstrideSymbol
    let role: ButtonRole?
    let perform: () -> Void

    var id: String { title }

    init(_ title: String, symbol: FuelstrideSymbol, role: ButtonRole? = nil, perform: @escaping () -> Void) {
        self.title = title
        self.symbol = symbol
        self.role = role
        self.perform = perform
    }
}

/// One group on a receipt list, headed by a tab in its aisle's or energy's colour, or by a plain
/// title when it has neither.
struct ReceiptSection: Identifiable, Equatable, Sendable {
    let id: String
    let title: String
    let aisle: DesignAisle?
    /// The tab colour of a group that is not an aisle.
    let energy: Energy?
    let lines: [ReceiptLine]

    init(id: String, title: String, aisle: DesignAisle? = nil, energy: Energy? = nil, lines: [ReceiptLine]) {
        self.id = id
        self.title = title
        self.aisle = aisle
        self.energy = energy
        self.lines = lines
    }
}

/// A small tab in an aisle's fixed colour, or in an energy's for a group that is not an aisle.
struct AisleTab: View {
    private enum Tone {
        case aisle(DesignAisle)
        case energy(Energy)
    }

    private let title: String
    private let tone: Tone

    @Environment(\.scheme) private var scheme

    init(_ title: String, aisle: DesignAisle) {
        self.title = title
        tone = .aisle(aisle)
    }

    init(_ title: String, energy: Energy) {
        self.title = title
        tone = .energy(energy)
    }

    private var fill: Color {
        switch tone {
        case .aisle(let aisle): scheme.aisleColor(aisle)
        case .energy(let energy): scheme.containerColor(energy)
        }
    }

    private var labelColor: Color {
        switch tone {
        case .aisle(let aisle): scheme.aisleLabelColor(aisle)
        case .energy(let energy): scheme.onContainerColor(energy)
        }
    }

    var body: some View {
        Text(title, role: .eyebrow, colorRole: nil)
            .foregroundStyle(labelColor)
            .padding(.horizontal, GeneratedTokens.Spacing.sm + 2)
            .padding(.vertical, 3)
            .background(fill, in: ShapeScale.xs.roundedRectangle)
            .accessibilityElement(children: .ignore)
            .accessibilityLabel(title)
            .accessibilityAddTraits(.isHeader)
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
