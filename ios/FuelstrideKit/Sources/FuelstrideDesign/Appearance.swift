import Foundation

/// The appearance choice in Settings: follow the system, or force light or dark.
public enum Appearance: String, CaseIterable, Sendable {
    case system
    case light
    case dark

    /// Whether the resolved scheme is dark, given the system's current setting.
    public func isDark(systemIsDark: Bool) -> Bool {
        switch self {
        case .system: systemIsDark
        case .light: false
        case .dark: true
        }
    }

    /// The forced colour scheme, or `nil` when following the system.
    public var forcedDark: Bool? {
        switch self {
        case .system: nil
        case .light: false
        case .dark: true
        }
    }
}

/// The person's saved appearance choice.
public struct AppearanceSettings: Sendable, Equatable {
    /// The seed colour the schemes are generated from.
    public var seed: GeneratedTokens.Seed
    /// Whether to follow the system appearance or force light or dark.
    public var appearance: Appearance

    public init(seed: GeneratedTokens.Seed = .brand, appearance: Appearance = .system) {
        self.seed = seed
        self.appearance = appearance
    }

    /// Resolves the scheme for the current system appearance.
    public func scheme(systemIsDark: Bool) -> Scheme {
        Scheme(seed: seed, isDark: appearance.isDark(systemIsDark: systemIsDark))
    }
}

/// Persists the appearance choice in `UserDefaults`.
public final class AppearanceStore {
    /// The key holding the chosen seed.
    public static let seedKey = "fuelstride.appearance.seed"
    /// The key holding the chosen appearance.
    public static let appearanceKey = "fuelstride.appearance.mode"

    private let defaults: UserDefaults

    public init(defaults: UserDefaults = .standard) {
        self.defaults = defaults
    }

    /// Reads the saved choice, falling back to the brand seed and system appearance.
    public func load() -> AppearanceSettings {
        let seed = GeneratedTokens.Seed(rawValue: defaults.string(forKey: Self.seedKey) ?? "") ?? .brand
        let appearance = Appearance(rawValue: defaults.string(forKey: Self.appearanceKey) ?? "") ?? .system
        return AppearanceSettings(seed: seed, appearance: appearance)
    }

    /// Saves the choice.
    public func save(_ settings: AppearanceSettings) {
        defaults.set(settings.seed.rawValue, forKey: Self.seedKey)
        defaults.set(settings.appearance.rawValue, forKey: Self.appearanceKey)
    }
}
