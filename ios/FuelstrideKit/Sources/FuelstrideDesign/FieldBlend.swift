import Foundation

/// Colour mixing for a page field that shifts from one energy toward another, such as an
/// onboarding step's `field.dawn` leaning into the step's energy.
public enum FieldBlend {
    /// How far a page field leans from the base energy toward the step's energy.
    public static let pageAmount = 0.6

    /// A linear sRGB mix of two opaque colours, `amount` of the way from `base` to `target`.
    /// Because luminance is convex in the channels, the mix is never lighter than the lighter of
    /// the two, so white text that passes on both still passes on the mix.
    public static func mix(_ base: UInt32, _ target: UInt32, amount: Double) -> UInt32 {
        let fraction = min(max(amount, 0), 1)
        var result: UInt32 = 0xFF00_0000
        for shift in [16, 8, 0] {
            let from = Double((base >> UInt32(shift)) & 0xFF)
            let to = Double((target >> UInt32(shift)) & 0xFF)
            result |= UInt32((from + (to - from) * fraction).rounded()) << UInt32(shift)
        }
        return result
    }

    /// The four field colours of `base` leaning toward `target`, deep to highlight.
    public static func colors(
        _ base: Energy,
        toward target: Energy?,
        isDark: Bool,
        amount: Double = pageAmount
    ) -> [UInt32] {
        let from = base.fieldColors(isDark: isDark)
        guard let target, target != base else { return from }
        let to = target.fieldColors(isDark: isDark)
        return zip(from, to).map { mix($0, $1, amount: amount) }
    }
}
