import FuelstrideDesign
import SwiftUI

/// Design system text: a Material 3 type role scaled by Dynamic Type, coloured by a role name.
struct Text: View {
    private let content: SwiftUI.Text
    private let role: TextRole
    private let colorRole: ColorRole?
    private let usesMonospacedDigits: Bool
    private let lineLimitValue: Int?
    private let minimumScaleFactorValue: CGFloat?

    @Environment(\.scheme) private var scheme
    @Environment(\.dynamicTypeSize) private var dynamicTypeSize
    @Environment(\.font) private var environmentFont: Font?
    @Environment(\.isOnFieldContent) private var isOnField

    init(
        _ key: LocalizedStringKey,
        role: TextRole = .bodyLarge,
        colorRole: ColorRole? = nil,
        monospacedDigits: Bool = false,
        lineLimit: Int? = nil,
        minimumScaleFactor: CGFloat? = nil
    ) {
        self.content = SwiftUI.Text(key)
        self.role = role
        self.colorRole = colorRole
        self.usesMonospacedDigits = monospacedDigits
        self.lineLimitValue = lineLimit
        self.minimumScaleFactorValue = minimumScaleFactor
    }

    init<S: StringProtocol>(
        _ content: S,
        role: TextRole = .bodyLarge,
        colorRole: ColorRole? = nil,
        monospacedDigits: Bool = false,
        lineLimit: Int? = nil,
        minimumScaleFactor: CGFloat? = nil
    ) {
        self.content = SwiftUI.Text(verbatim: String(content))
        self.role = role
        self.colorRole = colorRole
        self.usesMonospacedDigits = monospacedDigits
        self.lineLimitValue = lineLimit
        self.minimumScaleFactorValue = minimumScaleFactor
    }

    init(
        verbatim: String,
        role: TextRole = .bodyLarge,
        colorRole: ColorRole? = nil,
        monospacedDigits: Bool = false,
        lineLimit: Int? = nil,
        minimumScaleFactor: CGFloat? = nil
    ) {
        self.content = SwiftUI.Text(verbatim: verbatim)
        self.role = role
        self.colorRole = colorRole
        self.usesMonospacedDigits = monospacedDigits
        self.lineLimitValue = lineLimit
        self.minimumScaleFactorValue = minimumScaleFactor
    }

    var body: some View {
        styled
            .textCase(role.token.uppercase ? .uppercase : nil)
            .modifier(OptionalForegroundStyle(color: resolvedColor))
    }

    private var resolvedColor: Color? {
        if let colorRole {
            return scheme.color(colorRole)
        }
        if isOnField {
            return Color(argb: GeneratedTokens.Fields.stride.onField)
        }
        return nil
    }

    @ViewBuilder
    private var styled: some View {
        if let environmentFont {
            let font = usesMonospacedDigits ? environmentFont.monospacedDigit() : environmentFont
            content
                .font(font)
                .lineLimit(lineLimitValue)
                .minimumScaleFactor(minimumScaleFactorValue ?? 1)
        } else {
            let style = role.style(at: dynamicTypeSize.typeSizeStep)
            content
                .font(DesignFont.font(
                    for: role,
                    step: dynamicTypeSize.typeSizeStep,
                    monospacedDigits: usesMonospacedDigits
                ))
                .tracking(style.letterSpacing)
                .lineSpacing(max(0, style.lineHeight - style.size))
                .lineLimit(lineLimitValue)
                .minimumScaleFactor(minimumScaleFactorValue ?? 1)
        }
    }
}

private struct OptionalForegroundStyle: ViewModifier {
    let color: Color?

    func body(content: Content) -> some View {
        if let color {
            content.foregroundStyle(color)
        } else {
            content
        }
    }
}

/// A symbol from the shared SF Symbols mapping.
struct Icon: View {
    let symbol: FuelstrideSymbol
    var accessibilityLabel: String?
    var size: CGFloat = 20
    var colorRole: ColorRole?

    @Environment(\.scheme) private var scheme

    init(
        _ symbol: FuelstrideSymbol,
        accessibilityLabel: String? = nil,
        size: CGFloat = 20,
        colorRole: ColorRole? = nil
    ) {
        self.symbol = symbol
        self.accessibilityLabel = accessibilityLabel
        self.size = size
        self.colorRole = colorRole
    }

    var body: some View {
        base
            .modifier(OptionalAccessibilityLabel(label: accessibilityLabel))
            .accessibilityHidden(accessibilityLabel == nil)
    }

    @ViewBuilder
    private var base: some View {
        if let colorRole {
            image.foregroundStyle(scheme.color(colorRole))
        } else {
            image
        }
    }

    private var image: some View {
        Image(systemName: symbol.systemName).font(.system(size: size, weight: .medium))
    }
}

/// A hairline divider in the outline variant role. Decorative, so hidden from assistive technology.
struct Divider: View {
    var colorRole: ColorRole = .outlineVariant

    @Environment(\.scheme) private var scheme

    var body: some View {
        Rectangle()
            .fill(scheme.color(colorRole))
            .frame(maxWidth: .infinity)
            .frame(height: 1)
            .accessibilityHidden(true)
    }
}

/// A loading placeholder that pulses gently unless Reduce Motion is on.
struct Skeleton: View {
    var width: CGFloat?
    var height: CGFloat = 16
    var shape: ShapeScale = .xs
    var label: String = "Loading"

    @Environment(\.scheme) private var scheme
    @Environment(\.accessibilityReduceMotion) private var systemReduceMotion
    @Environment(\.accessibilityOverrides) private var overrides
    @Environment(\.isOnFieldContent) private var isOnField
    @State private var isPulsing = false

    private var reduceMotion: Bool {
        overrides.reduceMotion(system: systemReduceMotion)
    }

    init(width: CGFloat? = nil, height: CGFloat = 16, shape: ShapeScale = .xs, label: String = "Loading") {
        self.width = width
        self.height = height
        self.shape = shape
        self.label = label
    }

    var body: some View {
        shape.roundedRectangle
            .fill(
                isOnField
                    ? Color(argb: GeneratedTokens.Fields.stride.onField).opacity(0.25)
                    : scheme.color(.surfaceContainerHighest)
            )
            .frame(width: width, height: height)
            .opacity(isPulsing ? 0.6 : 1)
            .animation(pulseAnimation, value: isPulsing)
            .onAppear {
                if !reduceMotion {
                    isPulsing = true
                }
            }
            .accessibilityElement(children: .ignore)
            .accessibilityLabel(label)
    }

    private var pulseAnimation: Animation? {
        reduceMotion ? nil : .easeInOut(duration: 0.9).repeatForever(autoreverses: true)
    }
}
