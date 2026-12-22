import Foundation

/// The four kinds of training day, matching the DayType values in FuelstrideKit.
public enum DayKind: String, CaseIterable, Sendable {
    case rest
    case easy
    case hard
    case long

    /// The Fuel energy follows whether the day is hard or long.
    public var fuelEnergy: Energy {
        switch self {
        case .rest: .dusk
        case .easy: .stride
        case .hard, .long: .fuel
        }
    }
}

/// Written statements and short summaries from `docs/DESIGN_LANGUAGE.md` §4 and §12.
///
/// Statements are written, not generated: short, concrete and kind. Never guilt, never a medical
/// claim.
public enum Statements {
    /// The spoken headline for a training day type.
    public static func day(_ kind: DayKind) -> String {
        switch kind {
        case .rest: "Rest. You earned it."
        case .easy: "Easy day. Keep it easy."
        case .hard: "Hard day. Eat for it."
        case .long: "Long run tomorrow. Carbs tonight."
        }
    }

    /// The spoken headline for a readiness score.
    public static func readiness(_ score: Int) -> String {
        switch score {
        case 80...: "Ready to go. Make it count."
        case 60..<80: "Steady. Keep it even."
        case 40..<60: "Easy does it today."
        default: "Rest. You earned it."
        }
    }

    /// Splits a statement at sentence boundaries, keeping each sentence whole on its own line.
    public static func statementLines(_ text: String) -> [String] {
        let collapsed = text
            .split(whereSeparator: \.isWhitespace)
            .joined(separator: " ")
        guard !collapsed.isEmpty else { return [] }
        var lines: [String] = []
        var current = ""
        for character in collapsed {
            current.append(character)
            if character == "." || character == "!" || character == "?" {
                lines.append(current)
                current = ""
            }
        }
        if !current.trimmingCharacters(in: .whitespaces).isEmpty {
            lines.append(current)
        }
        return lines
            .map { $0.trimmingCharacters(in: .whitespaces) }
            .filter { !$0.isEmpty }
    }

    /// The statement with a line break between sentences and no orphan-prone wrap inside one.
    public static func statementText(_ text: String) -> String {
        statementLines(text).joined(separator: "\n")
    }

    /// The eyebrow above a grocery list's running total.
    public static func itemsLeft(_ count: Int) -> String {
        if count == 0 {
            return "Estimated total · all ticked off"
        }
        return count == 1 ? "Estimated total · 1 item left" : "Estimated total · \(count) items left"
    }

    /// A plain one-line summary of a meal's kilojoules.
    public static func kilojoules(_ value: Int) -> String {
        let digits = String(abs(value))
        var grouped = ""
        for (index, character) in digits.enumerated() {
            if index > 0 && (digits.count - index) % 3 == 0 {
                grouped.append(",")
            }
            grouped.append(character)
        }
        let sign = value < 0 ? "-" : ""
        return "\(sign)\(grouped) kJ"
    }
}
