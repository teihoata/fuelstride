import Foundation

/// The spacing scale from the design language: a 4-point grid.
public enum Spacing {
    /// One grid step, in points.
    public static let grid: CGFloat = 4

    /// Returns the spacing for a number of grid steps.
    ///
    ///     Spacing.points(4) // 16
    public static func points(_ steps: Int) -> CGFloat {
        CGFloat(steps) * grid
    }
}
