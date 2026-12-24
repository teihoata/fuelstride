import FuelstrideDesign
import Observation
import SwiftUI
import UIKit

private struct SchemeEnvironmentKey: EnvironmentKey {
    static let defaultValue = Scheme(seed: .brand, isDark: false)
}

extension EnvironmentValues {
    /// The active colour scheme, supplied by `fuelstrideTheme(_:)` or `fuelstrideScheme(_:)`.
    var scheme: Scheme {
        get { self[SchemeEnvironmentKey.self] }
        set { self[SchemeEnvironmentKey.self] = newValue }
    }
}

extension Color {
    init(argb: UInt32) {
        let red = Double((argb >> 16) & 0xFF) / 255.0
        let green = Double((argb >> 8) & 0xFF) / 255.0
        let blue = Double(argb & 0xFF) / 255.0
        self.init(.sRGB, red: red, green: green, blue: blue, opacity: 1)
    }
}

extension Scheme {
    /// The SwiftUI colour for a role.
    func color(_ role: ColorRole) -> Color {
        Color(argb: self[role])
    }

    /// The SwiftUI colour for a semantic data colour, in this scheme's tone.
    func dataColor(_ token: GeneratedTokens.DataColor) -> Color {
        Color(argb: argb(for: token))
    }

    /// The SwiftUI colours of an energy's field, deep to highlight.
    func fieldColors(_ energy: Energy) -> [Color] {
        self.argb(for: energy).map { Color(argb: $0) }
    }

    /// The SwiftUI colour for an energy's accent role.
    func accentColor(_ energy: Energy) -> Color {
        color(energy.role.accent)
    }

    /// The colour for text or glyphs: an explicit role, white on an energy field, or ink.
    func inkColor(_ role: ColorRole?, onField: Bool) -> Color {
        if let role {
            return color(role)
        }
        if onField {
            return Color(argb: GeneratedTokens.Fields.stride.onField)
        }
        return color(.onSurface)
    }

    /// The SwiftUI colour for an energy's filled container role.
    func containerColor(_ energy: Energy) -> Color {
        color(energy.role.container)
    }

    /// The SwiftUI colour for text on an energy's filled container role.
    func onContainerColor(_ energy: Energy) -> Color {
        color(energy.role.onContainer)
    }

    /// The paper background colour for receipts.
    var paperSurface: Color { Color(argb: paper.surface) }
    /// The ink colour on receipts.
    var paperOnSurface: Color { Color(argb: paper.onSurface) }
    /// The muted ink colour on receipts.
    var paperVariant: Color { Color(argb: paper.variant) }
    /// The rule colour on receipts.
    var paperRule: Color { Color(argb: paper.rule) }

    /// The aisle colour in this scheme's tone.
    func aisleColor(_ aisle: DesignAisle) -> Color {
        Color(argb: aisle.argb(isDark: isDark))
    }

    /// The readable label colour on a filled aisle tab.
    func aisleLabelColor(_ aisle: DesignAisle) -> Color {
        let fill = aisle.argb(isDark: isDark)
        return Contrast.relativeLuminance(of: fill) > 0.3 ? color(.surface) : color(.onPrimary)
    }
}

extension ShapeScale {
    /// The continuous rounded rectangle for this corner radius.
    var roundedRectangle: RoundedRectangle {
        RoundedRectangle(cornerRadius: radius, style: .continuous)
    }
}

/// A hero card's asymmetric continuous corners: `xl` on top-leading and bottom-trailing, `lg` on
/// the other two, from `docs/DESIGN_LANGUAGE.md` §3.
var heroCardShape: UnevenRoundedRectangle {
    UnevenRoundedRectangle(
        topLeadingRadius: GeneratedTokens.Shape.xl,
        bottomLeadingRadius: GeneratedTokens.Shape.lg,
        bottomTrailingRadius: GeneratedTokens.Shape.xl,
        topTrailingRadius: GeneratedTokens.Shape.lg,
        style: .continuous
    )
}

extension DynamicTypeSize {
    /// The design system's capped Dynamic Type step for this system size.
    var typeSizeStep: TypeSizeStep {
        switch self {
        case .xSmall: .xSmall
        case .small: .small
        case .medium: .medium
        case .large: .large
        case .xLarge: .xLarge
        case .xxLarge: .xxLarge
        case .xxxLarge: .xxxLarge
        case .accessibility1: .accessibility1
        case .accessibility2: .accessibility2
        case .accessibility3: .accessibility3
        case .accessibility4: .accessibility4
        case .accessibility5: .accessibility5
        @unknown default: .large
        }
    }
}

enum DesignFont {
    static func weight(_ tokenWeight: Int) -> Font.Weight {
        if tokenWeight >= 800 {
            return .heavy
        }
        if tokenWeight >= 700 {
            return .bold
        }
        if tokenWeight >= 600 {
            return .semibold
        }
        if tokenWeight >= 500 {
            return .medium
        }
        return .regular
    }

    static func font(for role: TextRole, step: TypeSizeStep, monospacedDigits: Bool = false) -> Font {
        let style = role.style(at: step)
        var font = Font.system(size: style.size, weight: weight(style.weight))
        if style.width == .expanded {
            font = font.width(.expanded)
        }
        return monospacedDigits ? font.monospacedDigit() : font
    }
}

/// The person's live appearance choice; changes persist and update the scheme immediately.
@MainActor
@Observable
final class ThemeSettings {
    var seed: GeneratedTokens.Seed {
        didSet { persist() }
    }

    var appearance: Appearance {
        didSet { persist() }
    }

    @ObservationIgnored private let store: AppearanceStore

    init(store: AppearanceStore = AppearanceStore()) {
        let loaded = store.load()
        self.store = store
        self.seed = loaded.seed
        self.appearance = loaded.appearance
    }

    /// The scheme for the system's current appearance.
    func scheme(systemIsDark: Bool) -> Scheme {
        AppearanceSettings(seed: seed, appearance: appearance).scheme(systemIsDark: systemIsDark)
    }

    private func persist() {
        store.save(AppearanceSettings(seed: seed, appearance: appearance))
    }
}

private struct ThemeModifier: ViewModifier {
    let theme: ThemeSettings
    @Environment(\.colorScheme) private var systemColorScheme

    /// Set on the windows, not with `preferredColorScheme`: going back to "System" with that left
    /// an open sheet half dark, with a white title on a light background.
    private static func apply(_ appearance: Appearance) {
        let style: UIUserInterfaceStyle = appearance.forcedDark.map { $0 ? .dark : .light } ?? .unspecified
        for case let scene as UIWindowScene in UIApplication.shared.connectedScenes {
            for window in scene.windows {
                window.overrideUserInterfaceStyle = style
            }
        }
    }

    func body(content: Content) -> some View {
        let scheme = theme.scheme(systemIsDark: systemColorScheme == .dark)
        return content
            .environment(\.scheme, scheme)
            .environment(\.colorScheme, scheme.isDark ? ColorScheme.dark : ColorScheme.light)
            .onChange(of: theme.appearance, initial: true) { _, appearance in
                Self.apply(appearance)
            }
            .tint(scheme.color(.primary))
    }
}

private struct SchemeModifier: ViewModifier {
    let scheme: Scheme

    func body(content: Content) -> some View {
        content
            .environment(\.scheme, scheme)
            .environment(\.colorScheme, scheme.isDark ? ColorScheme.dark : ColorScheme.light)
            .tint(scheme.color(.primary))
    }
}

/// Explicit accessibility preference overrides for previews and UI tests. A nil
/// value follows the system setting, as the live app always does.
struct AccessibilityOverrides: Equatable, Sendable {
    var reduceMotion: Bool?
    var reduceTransparency: Bool?

    static let system = AccessibilityOverrides(reduceMotion: nil, reduceTransparency: nil)

    func reduceMotion(system: Bool) -> Bool {
        reduceMotion ?? system
    }

    func reduceTransparency(system: Bool) -> Bool {
        reduceTransparency ?? system
    }
}

private struct AccessibilityOverridesKey: EnvironmentKey {
    static let defaultValue = AccessibilityOverrides.system
}

extension EnvironmentValues {
    var accessibilityOverrides: AccessibilityOverrides {
        get { self[AccessibilityOverridesKey.self] }
        set { self[AccessibilityOverridesKey.self] = newValue }
    }
}

extension View {
    /// Applies the person's seed and appearance choice to the view tree.
    func fuelstrideTheme(_ theme: ThemeSettings) -> some View {
        modifier(ThemeModifier(theme: theme))
    }

    /// Applies one explicit scheme to the view tree, for previews and rendered tests.
    func fuelstrideScheme(_ scheme: Scheme) -> some View {
        modifier(SchemeModifier(scheme: scheme))
    }
}

struct OptionalAccessibilityLabel: ViewModifier {
    let label: String?

    func body(content: Content) -> some View {
        if let label {
            content.accessibilityLabel(label)
        } else {
            content
        }
    }
}
