import Foundation

/// Deterministic number formatting for visible labels in the design system.
enum DesignFormat {
    /// Rounds to at most one decimal place and drops a trailing `.0`.
    static func number(_ value: Double) -> String {
        let tenths = Int((abs(value) * 10).rounded())
        let whole = tenths / 10
        let fraction = tenths % 10
        let sign = value < 0 ? "-" : ""
        return fraction == 0 ? "\(sign)\(whole)" : "\(sign)\(whole).\(fraction)"
    }
}
