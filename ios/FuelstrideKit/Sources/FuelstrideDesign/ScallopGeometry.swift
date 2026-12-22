import Foundation

/// One normalised point of a scallop outline, in the unit square.
public struct ScallopPoint: Equatable, Sendable {
    public let unitX: Double
    public let unitY: Double

    public init(unitX: Double, unitY: Double) {
        self.unitX = unitX
        self.unitY = unitY
    }
}

/// The pure geometry of the 12-lobed scallop "cookie" shape from `docs/DESIGN_LANGUAGE.md` §3.
///
/// The outline is sampled from a circle whose radius dips inward by `depth` of the outer radius
/// between each lobe: `r(t) = 1 - depth * (1 - cos(lobes * 2π t)) / 2`. The first point is the top
/// of the shape, and the points run clockwise in screen coordinates (y grows down).
public enum ScallopGeometry {
    /// The default lobes from the generated shape token.
    public static var defaultLobes: Int { GeneratedTokens.Shape.scallop.lobes }
    /// The default inward depth from the generated shape token.
    public static var defaultDepth: Double { GeneratedTokens.Shape.scallop.depth }

    /// Samples the outline in the unit square, starting at the top and running clockwise.
    ///
    /// The returned array repeats the first point only implicitly: the last point is one sample
    /// before the start, so a closed path can append the first point itself.
    public static func points(
        lobes: Int = defaultLobes,
        depth: Double = defaultDepth,
        samplesPerLobe: Int = 12
    ) -> [ScallopPoint] {
        let lobeCount = max(lobes, 1)
        let sampleCount = max(samplesPerLobe, 1)
        let dip = min(max(depth, 0), 1)
        let total = lobeCount * sampleCount
        return (0..<total).map { index in
            let fraction = Double(index) / Double(total)
            let angle = 2 * Double.pi * fraction
            let radius = 1 - dip * (1 - cos(Double(lobeCount) * angle)) / 2
            return ScallopPoint(
                unitX: 0.5 + 0.5 * radius * sin(angle),
                unitY: 0.5 - 0.5 * radius * cos(angle)
            )
        }
    }

    /// The radius at an angle in radians, as a fraction of the outer radius.
    public static func radius(
        at angle: Double,
        lobes: Int = defaultLobes,
        depth: Double = defaultDepth
    ) -> Double {
        let lobeCount = max(lobes, 1)
        let dip = min(max(depth, 0), 1)
        return 1 - dip * (1 - cos(Double(lobeCount) * angle)) / 2
    }
}
