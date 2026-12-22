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

    /// Groups a whole number with commas, for example `11,200`.
    static func grouped(_ value: Int) -> String {
        let digits = String(abs(value))
        var grouped = ""
        for (index, character) in digits.enumerated() {
            if index > 0 && (digits.count - index) % 3 == 0 {
                grouped.append(",")
            }
            grouped.append(character)
        }
        return (value < 0 ? "-" : "") + grouped
    }

    /// Groups a double as whole kilojoules, for example `11,200`.
    static func grouped(_ value: Double) -> String {
        grouped(Int(value.rounded()))
    }
}
