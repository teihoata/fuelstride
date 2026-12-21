import Foundation

/// The Material 3 colour roles from `docs/DESIGN_LANGUAGE.md` §1, matching the generated tokens.
public enum ColorRole: String, CaseIterable, Sendable {
    case primary
    case onPrimary
    case primaryContainer
    case onPrimaryContainer
    case secondary
    case onSecondary
    case secondaryContainer
    case onSecondaryContainer
    case tertiary
    case onTertiary
    case tertiaryContainer
    case onTertiaryContainer
    case error
    case onError
    case errorContainer
    case onErrorContainer
    case surface
    case onSurface
    case onSurfaceVariant
    case surfaceContainerLowest
    case surfaceContainerLow
    case surfaceContainer
    case surfaceContainerHigh
    case surfaceContainerHighest
    case outline
    case outlineVariant
    case scrim
    case inverseSurface
    case inverseOnSurface

    // swiftlint:disable cyclomatic_complexity
    /// Reads this role from a generated palette.
    public func resolve(in palette: GeneratedTokens.ColorScheme) -> UInt32 {
        switch self {
        case .primary: palette.primary
        case .onPrimary: palette.onPrimary
        case .primaryContainer: palette.primaryContainer
        case .onPrimaryContainer: palette.onPrimaryContainer
        case .secondary: palette.secondary
        case .onSecondary: palette.onSecondary
        case .secondaryContainer: palette.secondaryContainer
        case .onSecondaryContainer: palette.onSecondaryContainer
        case .tertiary: palette.tertiary
        case .onTertiary: palette.onTertiary
        case .tertiaryContainer: palette.tertiaryContainer
        case .onTertiaryContainer: palette.onTertiaryContainer
        case .error: palette.error
        case .onError: palette.onError
        case .errorContainer: palette.errorContainer
        case .onErrorContainer: palette.onErrorContainer
        case .surface: palette.surface
        case .onSurface: palette.onSurface
        case .onSurfaceVariant: palette.onSurfaceVariant
        case .surfaceContainerLowest: palette.surfaceContainerLowest
        case .surfaceContainerLow: palette.surfaceContainerLow
        case .surfaceContainer: palette.surfaceContainer
        case .surfaceContainerHigh: palette.surfaceContainerHigh
        case .surfaceContainerHighest: palette.surfaceContainerHighest
        case .outline: palette.outline
        case .outlineVariant: palette.outlineVariant
        case .scrim: palette.scrim
        case .inverseSurface: palette.inverseSurface
        case .inverseOnSurface: palette.inverseOnSurface
        }
    }
    // swiftlint:enable cyclomatic_complexity
}

/// The tonal levels content sits on, from `docs/DESIGN_LANGUAGE.md` §2.
public enum SurfaceLevel: String, CaseIterable, Sendable {
    case lowest
    case low
    case container
    case high
    case highest

    /// The surface role this tonal level uses.
    public var role: ColorRole {
        switch self {
        case .lowest: .surfaceContainerLowest
        case .low: .surfaceContainerLow
        case .container: .surfaceContainer
        case .high: .surfaceContainerHigh
        case .highest: .surfaceContainerHighest
        }
    }
}

/// A resolved light or dark Material 3 scheme for one seed.
///
/// Screens never use raw hex values: every colour is a role read from the scheme in the
/// SwiftUI environment.
public struct Scheme: Sendable, Equatable {
    /// The seed the scheme was generated from.
    public let seed: GeneratedTokens.Seed
    /// Whether this is the dark scheme.
    public let isDark: Bool
    private let palette: GeneratedTokens.ColorScheme

    /// Resolves a scheme for a seed and appearance.
    public init(seed: GeneratedTokens.Seed, isDark: Bool) {
        self.seed = seed
        self.isDark = isDark
        self.palette = Self.palette(seed: seed, isDark: isDark)
    }

    /// The packed ARGB value of a role.
    public subscript(role: ColorRole) -> UInt32 {
        role.resolve(in: palette)
    }

    /// The packed ARGB value of a semantic data colour, in this scheme's light or dark tone.
    public func argb(for data: GeneratedTokens.DataColor) -> UInt32 {
        data.argb(isDark: isDark)
    }

    private static func palette(seed: GeneratedTokens.Seed, isDark: Bool) -> GeneratedTokens.ColorScheme {
        let table = isDark ? GeneratedTokens.darkSchemes : GeneratedTokens.lightSchemes
        guard let palette = table[seed] else {
            preconditionFailure("Generated tokens are missing the \(isDark ? "dark" : "light") scheme for \(seed).")
        }
        return palette
    }
}
