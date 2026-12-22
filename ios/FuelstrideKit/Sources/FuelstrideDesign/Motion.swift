import Foundation

/// The four shared motion springs from `docs/DESIGN_LANGUAGE.md` §6.
public enum MotionRole: String, CaseIterable, Sendable {
    case spatialFast
    case spatialDefault
    case spatialBouncy
    case effectsDefault

    /// The generated spring token.
    public var token: GeneratedTokens.SpringToken {
        switch self {
        case .spatialFast: GeneratedTokens.Motion.spatialFast
        case .spatialDefault: GeneratedTokens.Motion.spatialDefault
        case .spatialBouncy: GeneratedTokens.Motion.spatialBouncy
        case .effectsDefault: GeneratedTokens.Motion.effectsDefault
        }
    }
}

/// A motion resolved for the current Reduce Motion setting.
public struct MotionSpec: Sendable, Equatable {
    public enum Kind: String, Sendable {
        case spring
        case crossfade
    }

    public let kind: Kind
    /// SwiftUI spring response in seconds, or the cross-fade duration.
    public let response: Double
    /// SwiftUI spring damping fraction.
    public let dampingRatio: Double
    /// The cross-fade duration when Reduce Motion is on.
    public let duration: Double
}

/// Resolves motion tokens, replacing movement with a short cross-fade when Reduce Motion is on.
public enum Motion {
    /// The cross-fade duration used when Reduce Motion is on.
    public static let crossfadeDuration: Double = 0.15

    public static func spec(for role: MotionRole, reduceMotion: Bool) -> MotionSpec {
        if reduceMotion {
            return MotionSpec(
                kind: .crossfade,
                response: crossfadeDuration,
                dampingRatio: 1,
                duration: crossfadeDuration
            )
        }
        let token = role.token
        return MotionSpec(
            kind: .spring,
            response: token.response,
            dampingRatio: token.dampingRatio,
            duration: token.response
        )
    }
}
