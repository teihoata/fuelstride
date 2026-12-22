import Foundation

/// The five corner radii from `docs/DESIGN_LANGUAGE.md` §3.
///
/// Shapes are always continuous rounded rectangles (a radius of `full` reads as a capsule).
public enum ShapeScale: String, CaseIterable, Sendable {
    case xs
    case sm
    case md
    case lg
    case xl
    case full

    /// The corner radius in points.
    public var radius: CGFloat {
        switch self {
        case .xs: GeneratedTokens.Shape.xs
        case .sm: GeneratedTokens.Shape.sm
        case .md: GeneratedTokens.Shape.md
        case .lg: GeneratedTokens.Shape.lg
        case .xl: GeneratedTokens.Shape.xl
        case .full: GeneratedTokens.Shape.full
        }
    }

    /// Whether the shape is a capsule at any practical size.
    public var isFull: Bool { self == .full }
}
