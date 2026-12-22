import Foundation

/// A day of the training-load skyline, reduced to what its accessibility text needs.
public struct SkylineDaySummary: Equatable, Sendable {
    public let label: String
    public let load: Double
    public let isRest: Bool

    public init(label: String, load: Double, isRest: Bool) {
        self.label = label
        self.load = load
        self.isRest = isRest
    }
}

/// Pure accessibility labels and values for the design system v2 components.
///
/// Components pass these strings straight to `.accessibilityLabel` and `.accessibilityValue`,
/// so the wording is tested once on Linux and visible in the component code on the Mac runner.
public enum AccessibilityText {
    /// The shared label for the training-load skyline.
    public static let skylineLabel = "Training load"
    /// The shared label for the macro plate ring.
    public static let plateLabel = "Macro split"

    /// A number in a hero style with its eyebrow and unit.
    public static func heroNumber(eyebrow: String?, value: String, unit: String?) -> String {
        var parts: [String] = []
        if let eyebrow {
            parts.append(eyebrow)
        }
        parts.append(value)
        if let unit {
            parts.append(unit)
        }
        return parts.joined(separator: ", ")
    }

    /// A gauge's label.
    public static func gaugeLabel(_ label: String) -> String {
        "\(label) gauge"
    }

    /// A gauge's value text: the settled number, optional unit and percentage complete.
    public static func gaugeValue(value: String, unit: String?, progress: Double) -> String {
        let suffix = unit.map { " \($0)" } ?? ""
        return "\(value)\(suffix), \(AccessibilitySummary.percent(progress))"
    }

    /// The plate ring's spoken macro split and total, already formatted in the person's unit.
    public static func plateValue(proteinG: Double, carbsG: Double, fatG: Double, total: String) -> String {
        AccessibilitySummary.macros(proteinG: proteinG, carbsG: carbsG, fatG: fatG)
            + " Total \(total)."
    }

    /// The training-load skyline's week summary.
    public static func skylineValue(_ days: [SkylineDaySummary]) -> String {
        AccessibilitySummary.trend(values: days.map(\.load))
    }

    /// One skyline day's label.
    public static func skylineDay(_ day: SkylineDaySummary) -> String {
        if day.isRest {
            return "\(day.label), rest day"
        }
        return "\(day.label), load \(number(day.load))"
    }

    /// A receipt row's name, quantity and price.
    public static func receiptRow(name: String, quantity: String, price: String) -> String {
        [name, quantity, price].filter { !$0.isEmpty }.joined(separator: ", ")
    }

    /// A receipt row's ticked state.
    public static func receiptState(ticked: Bool) -> String {
        ticked ? "Ticked" : "Not ticked"
    }

    /// A till total's formatted value.
    public static func tillTotal(cents: Int) -> String {
        RollingNumbers.dollars(cents: cents)
    }

    /// A chat bubble's speaker and text.
    public static func bubble(isPerson: Bool, text: String) -> String {
        (isPerson ? "You: " : "Coach: ") + text
    }

    /// A scallop badge's completion state.
    public static func badgeState(filled: Bool) -> String {
        filled ? "Done" : "Not done"
    }

    /// An energy tile's static eyebrow, value and line.
    public static func tileSummary(eyebrow: String, value: String, unit: String?, line: String) -> String {
        let amount = [value, unit].compactMap { $0 }.joined(separator: " ")
        return [eyebrow, amount, line].joined(separator: ", ")
    }

    /// An energy tile's action button label.
    public static func tileAction(eyebrow: String, action: String) -> String {
        "\(eyebrow), \(action)"
    }

    /// A week strip day's label, including the energy of anything planned when it is known.
    public static func weekDay(
        weekday: String,
        dayNumber: Int,
        isToday: Bool,
        markerLabel: String,
        energyLabel: String? = nil
    ) -> String {
        var parts = ["\(weekday) \(dayNumber)"]
        if isToday {
            parts.append("today")
        }
        parts.append(markerLabel)
        if let energyLabel {
            parts.append(energyLabel)
        }
        return parts.joined(separator: ", ")
    }

    /// A compact number with at most one decimal place.
    public static func number(_ value: Double) -> String {
        let tenths = Int((abs(value) * 10).rounded())
        let whole = tenths / 10
        let fraction = tenths % 10
        let sign = value < 0 ? "-" : ""
        return fraction == 0 ? "\(sign)\(whole)" : "\(sign)\(whole).\(fraction)"
    }
}
