import Foundation

/// Plain-language summaries for charts and bars, so nothing depends on colour or shape alone.
public enum AccessibilitySummary {
    /// A summary of a trend chart's values, for example "Trend from 8 to 12 kJ. High 14 kJ, low 6 kJ."
    public static func trend(values: [Double], unit: String? = nil) -> String {
        guard let first = values.first, let last = values.last else {
            return "No data yet."
        }
        let suffix = unit.flatMap { $0.isEmpty ? nil : " \($0)" } ?? ""
        if values.count == 1 {
            return "Today \(trimmed(first))\(suffix)."
        }
        guard let high = values.max(), let low = values.min() else {
            return "No data yet."
        }
        return "Trend from \(trimmed(first)) to \(trimmed(last))\(suffix). "
            + "High \(trimmed(high))\(suffix), low \(trimmed(low))\(suffix)."
    }

    /// The share of the total each zone holds, from raw values in any unit.
    public static func shares(of values: [Double]) -> [Double] {
        let total = values.reduce(0) { $0 + max($1, 0) }
        guard total > 0 else {
            return Array(repeating: 0, count: values.count)
        }
        return values.map { max($0, 0) / total }
    }

    /// A summary of time in the five heart-rate zones, from raw values in any unit.
    public static func zones(values: [Double]) -> String {
        let total = values.reduce(0) { $0 + max($1, 0) }
        guard total > 0 else {
            return "No heart-rate zone data yet."
        }
        let shares = shares(of: values)
        let parts = shares.enumerated().map { index, share in
            "Zone \(index + 1) \(percent(share))"
        }
        return parts.joined(separator: ", ") + "."
    }

    /// A summary of the macro split from grams of protein, carbohydrate and fat.
    public static func macros(proteinG: Double, carbsG: Double, fatG: Double) -> String {
        let grams = [proteinG, carbsG, fatG].map { max($0, 0) }
        let total = grams.reduce(0, +)
        guard total > 0 else {
            return "No macro data yet."
        }
        let names = ["Protein", "Carbohydrate", "Fat"]
        let parts = grams.enumerated().map { index, value in
            "\(names[index]) \(trimmed(value)) g, \(percent(value / total))"
        }
        return parts.joined(separator: "; ") + "."
    }

    /// A whole-number percentage for a 0...1 fraction.
    public static func percent(_ fraction: Double) -> String {
        let clamped = min(max(fraction, 0), 1)
        return "\(Int((clamped * 100).rounded()))%"
    }

    private static func trimmed(_ value: Double) -> String {
        let tenths = Int((abs(value) * 10).rounded())
        let whole = tenths / 10
        let fraction = tenths % 10
        let sign = value < 0 ? "-" : ""
        return fraction == 0 ? "\(sign)\(whole)" : "\(sign)\(whole).\(fraction)"
    }
}
