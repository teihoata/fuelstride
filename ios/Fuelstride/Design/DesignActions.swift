import FuelstrideDesign
import SwiftUI

/// The three icon button emphases.
enum IconButtonVariant: String, CaseIterable, Sendable {
    case standard
    case filled
    case tonal
}

/// A circular 44-point icon button. Its accessible name is always supplied by the caller.
struct IconButton: View {
    private let symbol: FuelstrideSymbol
    private let labelText: String
    private let variant: IconButtonVariant
    private let action: () -> Void

    @Environment(\.scheme) private var scheme

    init(
        _ symbol: FuelstrideSymbol,
        accessibilityLabel: String,
        variant: IconButtonVariant = .standard,
        action: @escaping () -> Void
    ) {
        self.symbol = symbol
        self.labelText = accessibilityLabel
        self.variant = variant
        self.action = action
    }

    var body: some View {
        SwiftUI.Button(action: action) {
            Icon(symbol, size: 20)
        }
        .buttonStyle(IconButtonStyle(variant: variant, scheme: scheme))
        .accessibilityLabel(labelText)
    }
}

private struct IconButtonStyle: SwiftUI.ButtonStyle {
    let variant: IconButtonVariant
    let scheme: Scheme

    func makeBody(configuration: Configuration) -> some View {
        IconButtonChrome(configuration: configuration, variant: variant, scheme: scheme)
    }
}

private struct IconButtonChrome: View {
    let configuration: SwiftUI.ButtonStyleConfiguration
    let variant: IconButtonVariant
    let scheme: Scheme

    @Environment(\.isEnabled) private var isEnabled

    var body: some View {
        configuration.label
            .foregroundStyle(foreground)
            .frame(width: 44, height: 44)
            .background(background, in: Circle())
            .contentShape(Circle())
            .opacity(isEnabled ? 1 : 0.38)
            .modifier(PressSquashModifier(isPressed: configuration.isPressed && isEnabled))
    }

    private var foreground: Color {
        switch variant {
        case .standard: scheme.color(.onSurface)
        case .filled: scheme.color(.onPrimaryContainer)
        case .tonal: scheme.color(.onSurface)
        }
    }

    private var background: Color {
        switch variant {
        case .standard: Color.clear
        case .filled: scheme.color(.primaryContainer)
        case .tonal: scheme.color(.surfaceContainerHighest)
        }
    }
}

/// The floating action button: a 56-point tonal circle, or an extended pill with a title.
struct Fab: View {
    private let symbol: FuelstrideSymbol
    private let labelText: String
    private let title: String?
    private let action: () -> Void

    @Environment(\.scheme) private var scheme

    init(
        _ symbol: FuelstrideSymbol,
        accessibilityLabel: String,
        title: String? = nil,
        action: @escaping () -> Void
    ) {
        self.symbol = symbol
        self.labelText = accessibilityLabel
        self.title = title
        self.action = action
    }

    var body: some View {
        SwiftUI.Button(action: action) {
            HStack(spacing: GeneratedTokens.Spacing.sm) {
                Icon(symbol, size: 24)
                if let title {
                    Text(title, role: .labelLarge)
                }
            }
            .foregroundStyle(scheme.color(.onPrimaryContainer))
            .padding(.horizontal, title == nil ? GeneratedTokens.Spacing.md : GeneratedTokens.Spacing.lg)
            .frame(minWidth: 56, minHeight: 56)
            .background(scheme.color(.primaryContainer), in: ShapeScale.full.roundedRectangle)
        }
        .buttonStyle(PressedButtonStyle())
        .accessibilityLabel(labelText)
    }
}

/// A floating group of actions on one glass pill. Actions inside are opaque controls, never glass.
struct ActionCluster<Content: View>: View {
    private let content: Content

    init(@ViewBuilder content: () -> Content) {
        self.content = content()
    }

    var body: some View {
        GlassSurface(shape: .full) {
            HStack(spacing: GeneratedTokens.Spacing.xs) {
                content
            }
            .padding(GeneratedTokens.Spacing.xs)
        }
    }
}

/// A compact rounded chip for filters, selections and tool activity.
struct Chip: View {
    private let title: String
    private let symbol: FuelstrideSymbol?
    private let isSelected: Bool
    private let action: (() -> Void)?

    init(
        _ title: String,
        systemImage: FuelstrideSymbol? = nil,
        isSelected: Bool = false,
        action: (() -> Void)? = nil
    ) {
        self.title = title
        self.symbol = systemImage
        self.isSelected = isSelected
        self.action = action
    }

    var body: some View {
        if let action {
            SwiftUI.Button(action: action) {
                content
            }
            .buttonStyle(PressedButtonStyle())
            .accessibilityLabel(title)
            .accessibilityAddTraits(isSelected ? .isSelected : [])
        } else {
            content
                .accessibilityElement(children: .ignore)
                .accessibilityLabel(title)
                .accessibilityValue(isSelected ? "Selected" : "Not selected")
        }
    }

    private var content: some View {
        ChipLabel(title, systemImage: symbol, isSelected: isSelected)
    }
}

/// The face of a tonal chip, for a chip or a link that looks like one.
struct ChipLabel: View {
    private let title: String
    private let symbol: FuelstrideSymbol?
    private let isSelected: Bool

    @Environment(\.scheme) private var scheme
    @Environment(\.energy) private var energy
    @Environment(\.isOnFieldContent) private var isOnField

    init(_ title: String, systemImage: FuelstrideSymbol? = nil, isSelected: Bool = false) {
        self.title = title
        self.symbol = systemImage
        self.isSelected = isSelected
    }

    var body: some View {
        HStack(spacing: GeneratedTokens.Spacing.xs) {
            if isSelected {
                Icon(.check, size: 16)
            } else if let symbol {
                Icon(symbol, size: 16)
            }
            // The chip colours its own title; on a field, `Text` would otherwise force `onField`.
            Text(title, role: .labelLarge)
                .onFieldContent(false)
        }
        .foregroundStyle(foreground)
        .padding(.horizontal, GeneratedTokens.Spacing.md)
        .padding(.vertical, GeneratedTokens.Spacing.sm)
        .frame(minHeight: 44)
        .background(background, in: ShapeScale.full.roundedRectangle)
        .contentShape(ShapeScale.full.roundedRectangle)
    }

    /// On an energy field the selected chip is solid `onField` with the field's deep colour on it,
    /// so it stands out from a field of the same energy.
    private var foreground: Color {
        if isOnField {
            return isSelected ? scheme.fieldColors(energy)[0] : Color(argb: GeneratedTokens.Fields.stride.onField)
        }
        return isSelected ? scheme.onContainerColor(energy) : scheme.color(.onSurfaceVariant)
    }

    private var background: Color {
        if isOnField {
            return isSelected
                ? Color(argb: GeneratedTokens.Fields.stride.onField)
                : Color(argb: GeneratedTokens.Fields.scrim.color).opacity(0.35)
        }
        return isSelected ? scheme.containerColor(energy) : scheme.color(.surfaceContainerHighest)
    }
}

/// A pressable link to a value. Rendered images have no navigation stack, which would draw a
/// link disabled, so they draw its label alone.
struct DesignLink<Value: Hashable, Label: View>: View {
    private let value: Value
    private let label: Label

    @Environment(\.isDesignFrozen) private var isFrozen

    init(value: Value, @ViewBuilder label: () -> Label) {
        self.value = value
        self.label = label()
    }

    var body: some View {
        if isFrozen {
            label
        } else {
            NavigationLink(value: value) {
                label
            }
            .buttonStyle(PressedButtonStyle())
        }
    }
}

/// A plain press style used by controls that draw their own background. It squashes to 96% with
/// the bouncy spring and springs back, or does nothing with Reduce Motion on.
struct PressedButtonStyle: SwiftUI.ButtonStyle {
    func makeBody(configuration: Configuration) -> some View {
        PressedButtonContent(configuration: configuration)
    }
}

private struct PressedButtonContent: View {
    let configuration: SwiftUI.ButtonStyleConfiguration

    @Environment(\.isEnabled) private var isEnabled

    var body: some View {
        configuration.label
            .opacity(isEnabled ? 1 : 0.38)
            .modifier(PressSquashModifier(isPressed: configuration.isPressed && isEnabled))
    }
}

/// Squashes a pressable view to 96% with the bouncy spring; Reduce Motion keeps it still.
struct PressSquashModifier: ViewModifier {
    let isPressed: Bool

    @Environment(\.accessibilityReduceMotion) private var reduceMotion

    func body(content: Content) -> some View {
        let pressed = isPressed && !reduceMotion
        content
            .scaleEffect(pressed ? 0.96 : 1)
            .animation(reduceMotion ? DesignMotion.crossfade : DesignMotion.spring(.spatialBouncy), value: isPressed)
    }
}
