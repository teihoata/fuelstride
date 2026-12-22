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
    ///
    /// A single long sentence (four or more words and more than 16 characters) is balanced over two
    /// lines so no line holds just one word.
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
        lines = lines
            .map { $0.trimmingCharacters(in: .whitespaces) }
            .filter { !$0.isEmpty }
        if lines.count == 1, let only = lines.first {
            lines = balancedSingleSentence(only)
        }
        return lines
    }

    private static func balancedSingleSentence(_ sentence: String) -> [String] {
        let words = sentence.split(separator: " ").map(String.init)
        guard words.count >= 4, sentence.count > 16 else { return [sentence] }
        var bestIndex = 2
        var bestDifference = Int.max
        for index in 2...(words.count - 2) {
            let first = words.prefix(index).joined(separator: " ").count
            let second = words.suffix(words.count - index).joined(separator: " ").count
            let difference = abs(first - second)
            if difference < bestDifference {
                bestDifference = difference
                bestIndex = index
            }
        }
        return [
            words.prefix(bestIndex).joined(separator: " "),
            words.suffix(words.count - bestIndex).joined(separator: " ")
        ]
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
