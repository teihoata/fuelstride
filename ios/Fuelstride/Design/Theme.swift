import FuelstrideDesign
import Observation
import SwiftUI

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
}

extension ShapeScale {
    /// The continuous rounded rectangle for this corner radius.
    var roundedRectangle: RoundedRectangle {
        RoundedRectangle(cornerRadius: radius, style: .continuous)
    }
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
        let font = Font.system(size: style.size, weight: weight(style.weight))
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

    func body(content: Content) -> some View {
        let scheme = theme.scheme(systemIsDark: systemColorScheme == .dark)
        let preferred: ColorScheme? = theme.appearance.forcedDark.map { $0 ? ColorScheme.dark : ColorScheme.light }
        return content
            .environment(\.scheme, scheme)
            .environment(\.colorScheme, scheme.isDark ? ColorScheme.dark : ColorScheme.light)
            .preferredColorScheme(preferred)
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
