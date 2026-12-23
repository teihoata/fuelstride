import FuelstrideDesign
import SwiftUI

/// The four Material 3 button emphases.
enum ButtonVariant: String, CaseIterable, Sendable {
    case filled
    case tonal
    case outlined
    case text
}

/// A themed action button. It takes a variant rather than a colour.
struct Button<Label: View>: View {
    private let variant: ButtonVariant
    private let shape: ShapeScale
    private let fillsWidth: Bool
    private let accessibilityText: String?
    private let action: () -> Void
    private let label: Label

    @Environment(\.scheme) private var scheme
    @Environment(\.dynamicTypeSize) private var dynamicTypeSize

    init(
        variant: ButtonVariant = .filled,
        shape: ShapeScale = .full,
        fillsWidth: Bool = false,
        accessibilityLabel: String? = nil,
        action: @escaping () -> Void,
        @ViewBuilder label: () -> Label
    ) {
        self.variant = variant
        self.shape = shape
        self.fillsWidth = fillsWidth
        self.accessibilityText = accessibilityLabel
        self.action = action
        self.label = label()
    }

    var body: some View {
        SwiftUI.Button(action: action) {
            label
                .font(DesignFont.font(for: .labelLarge, step: dynamicTypeSize.typeSizeStep))
        }
        .buttonStyle(DesignButtonStyle(
            variant: variant,
            shape: shape,
            fillsWidth: fillsWidth,
            scheme: scheme
        ))
        .modifier(OptionalAccessibilityLabel(label: accessibilityText))
    }
}

extension Button where Label == Text {
    init(
        _ title: LocalizedStringKey,
        variant: ButtonVariant = .filled,
        shape: ShapeScale = .full,
        fillsWidth: Bool = false,
        accessibilityLabel: String? = nil,
        action: @escaping () -> Void
    ) {
        self.init(
            variant: variant,
            shape: shape,
            fillsWidth: fillsWidth,
            accessibilityLabel: accessibilityLabel,
            action: action
        ) {
            Text(title, role: .labelLarge)
        }
    }

    init<S: StringProtocol>(
        _ title: S,
        variant: ButtonVariant = .filled,
        shape: ShapeScale = .full,
        fillsWidth: Bool = false,
        accessibilityLabel: String? = nil,
        action: @escaping () -> Void
    ) {
        self.init(
            variant: variant,
            shape: shape,
            fillsWidth: fillsWidth,
            accessibilityLabel: accessibilityLabel,
            action: action
        ) {
            Text(title, role: .labelLarge)
        }
    }
}

private struct DesignButtonStyle: SwiftUI.ButtonStyle {
    let variant: ButtonVariant
    let shape: ShapeScale
    let fillsWidth: Bool
    let scheme: Scheme

    func makeBody(configuration: Configuration) -> some View {
        DesignButtonChrome(
            configuration: configuration,
            variant: variant,
            shape: shape,
            fillsWidth: fillsWidth,
            scheme: scheme
        )
    }
}

private struct DesignButtonChrome: View {
    let configuration: SwiftUI.ButtonStyleConfiguration
    let variant: ButtonVariant
    let shape: ShapeScale
    let fillsWidth: Bool
    let scheme: Scheme

    @Environment(\.isEnabled) private var isEnabled
    @Environment(\.energy) private var energy

    var body: some View {
        configuration.label
            .foregroundStyle(foreground)
            .padding(.horizontal, horizontalPadding)
            .padding(.vertical, GeneratedTokens.Spacing.sm)
            .frame(minWidth: 44, minHeight: 44)
            .frame(maxWidth: fillsWidth ? .infinity : nil)
            .background(background, in: shape.roundedRectangle)
            .overlay {
                if variant == .outlined {
                    shape.roundedRectangle.stroke(scheme.color(.outline), lineWidth: 1)
                }
            }
            .contentShape(shape.roundedRectangle)
            // A filled button has its own disabled colours; the others just fade.
            .opacity(isEnabled || variant == .filled ? 1 : 0.38)
            .modifier(PressSquashModifier(isPressed: configuration.isPressed && isEnabled))
    }

    private var horizontalPadding: CGFloat {
        variant == .text ? GeneratedTokens.Spacing.sm : GeneratedTokens.Spacing.xl
    }

    private var foreground: Color {
        if variant == .filled && !isEnabled {
            return scheme.color(.onSurface).opacity(DisabledFill.labelOpacity)
        }
        return switch variant {
        case .filled: scheme.onContainerColor(energy)
        case .tonal: scheme.color(.onSurface)
        case .outlined, .text: scheme.accentColor(energy)
        }
    }

    private var background: Color {
        if variant == .filled && !isEnabled {
            return scheme.color(.onSurface).opacity(DisabledFill.fillOpacity)
        }
        return switch variant {
        case .filled: scheme.containerColor(energy)
        case .tonal: scheme.color(.surfaceContainerHighest)
        case .outlined, .text: Color.clear
        }
    }
}
