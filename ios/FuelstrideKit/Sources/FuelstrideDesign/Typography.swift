import Foundation

/// The system's Dynamic Type sizes, in the order SwiftUI exposes them.
///
/// The scale factors follow the system's body text sizes relative to the default (17 pt), capped at
/// 200% as `docs/DESIGN_LANGUAGE.md` §4 requires, so layouts must still wrap and stack.
public enum TypeSizeStep: String, CaseIterable, Sendable {
    case xSmall
    case small
    case medium
    case large
    case xLarge
    case xxLarge
    case xxxLarge
    case accessibility1
    case accessibility2
    case accessibility3
    case accessibility4
    case accessibility5

    /// The largest multiplier text is allowed to reach.
    public static let maximumScale: Double = 2

    /// The uncapped multiplier matching the system's body text at this size.
    public var rawScale: Double {
        switch self {
        case .xSmall: 14.0 / 17.0
        case .small: 15.0 / 17.0
        case .medium: 16.0 / 17.0
        case .large: 1
        case .xLarge: 19.0 / 17.0
        case .xxLarge: 21.0 / 17.0
        case .xxxLarge: 23.0 / 17.0
        case .accessibility1: 28.0 / 17.0
        case .accessibility2: 33.0 / 17.0
        case .accessibility3: 40.0 / 17.0
        case .accessibility4: 47.0 / 17.0
        case .accessibility5: 53.0 / 17.0
        }
    }

    /// The multiplier applied to the type scale, capped at `maximumScale`.
    public var scale: Double {
        min(rawScale, Self.maximumScale)
    }
}

/// The Material 3 type scale roles from `docs/DESIGN_LANGUAGE.md` §4.
public enum TextRole: String, CaseIterable, Sendable {
    case displayLarge
    case displayMedium
    case displaySmall
    case headlineLarge
    case headlineMedium
    case headlineSmall
    case titleLarge
    case titleMedium
    case titleSmall
    case bodyLarge
    case bodyMedium
    case bodySmall
    case labelLarge
    case labelMedium
    case labelSmall
    case hero
    case heroSmall
    case statement
    case eyebrow

    /// The generated type token for this role.
    public var token: GeneratedTokens.TypeStyleToken {
        switch self {
        case .displayLarge: GeneratedTokens.TypeScale.displayLarge
        case .displayMedium: GeneratedTokens.TypeScale.displayMedium
        case .displaySmall: GeneratedTokens.TypeScale.displaySmall
        case .headlineLarge: GeneratedTokens.TypeScale.headlineLarge
        case .headlineMedium: GeneratedTokens.TypeScale.headlineMedium
        case .headlineSmall: GeneratedTokens.TypeScale.headlineSmall
        case .titleLarge: GeneratedTokens.TypeScale.titleLarge
        case .titleMedium: GeneratedTokens.TypeScale.titleMedium
        case .titleSmall: GeneratedTokens.TypeScale.titleSmall
        case .bodyLarge: GeneratedTokens.TypeScale.bodyLarge
        case .bodyMedium: GeneratedTokens.TypeScale.bodyMedium
        case .bodySmall: GeneratedTokens.TypeScale.bodySmall
        case .labelLarge: GeneratedTokens.TypeScale.labelLarge
        case .labelMedium: GeneratedTokens.TypeScale.labelMedium
        case .labelSmall: GeneratedTokens.TypeScale.labelSmall
        case .hero: GeneratedTokens.TypeScale.hero
        case .heroSmall: GeneratedTokens.TypeScale.heroSmall
        case .statement: GeneratedTokens.TypeScale.statement
        case .eyebrow: GeneratedTokens.TypeScale.eyebrow
        }
    }

    /// The largest Dynamic Type multiplier for this role. Hero and statement styles stop at
    /// 130%; everything else scales to 200%.
    public var maximumScale: Double {
        switch self {
        case .hero, .statement: 1.3
        default: TypeSizeStep.maximumScale
        }
    }

    /// The token resolved for a Dynamic Type step.
    public func style(at step: TypeSizeStep) -> ResolvedTextStyle {
        token.resolved(scale: min(step.scale, maximumScale))
    }
}

/// A type token after Dynamic Type scaling.
public struct ResolvedTextStyle: Sendable, Equatable {
    public let size: CGFloat
    public let lineHeight: CGFloat
    public let letterSpacing: CGFloat
    public let weight: Int
    public let width: GeneratedTokens.TextWidth
    public let uppercase: Bool
}

extension GeneratedTokens.TypeStyleToken {
    /// Scales the token's size, line height and tracking by a Dynamic Type multiplier.
    public func resolved(scale: Double) -> ResolvedTextStyle {
        let factor = CGFloat(scale)
        return ResolvedTextStyle(
            size: size * factor,
            lineHeight: lineHeight * factor,
            letterSpacing: letterSpacing * factor,
            weight: weight,
            width: width,
            uppercase: uppercase
        )
    }
}
