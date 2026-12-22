import Foundation

/// How a number's digits change from one formatted string to the next.
public struct RollingNumberPlan: Equatable, Sendable {
    /// One right-aligned character column.
    public struct Column: Equatable, Sendable {
        /// The settled character before the roll.
        public let from: Character?
        /// The settled character after the roll.
        public let to: Character
        /// Whether the target character is a digit that rolls.
        public let isDigit: Bool

        /// The digit value the column starts from, or `nil` when it does not roll.
        public var startDigit: Double? {
            guard isDigit else { return nil }
            if let from, let value = Self.digitValue(from) {
                return Double(value)
            }
            return 0
        }

        /// The digit value the column ends on, or `nil` when it does not roll.
        public var endDigit: Double? {
            guard isDigit else { return nil }
            return to.wholeNumberValue.map(Double.init) ?? 0
        }

        /// Whether this column changes at all.
        public var changes: Bool {
            isDigit && from != to
        }

        /// The column's digit at a 0...1 progress, or `nil` when it does not roll.
        public func digit(at progress: Double) -> Double? {
            guard let startDigit, let endDigit else { return nil }
            let clamped = min(max(progress, 0), 1)
            return startDigit + (endDigit - startDigit) * clamped
        }

        private static func digitValue(_ character: Character) -> Int? {
            character.wholeNumberValue
        }
    }

    /// The columns from leading to trailing, right-aligned like the like-positioned digits.
    public let columns: [Column]
    /// The target text.
    public let text: String

    /// Whether any digit column rolls.
    public var changes: Bool {
        columns.contains { $0.changes }
    }

    /// The digits at a 0...1 progress, one per column, for digit columns only.
    public func digits(at progress: Double) -> [Double?] {
        columns.map { $0.digit(at: progress) }
    }
}

/// Pure helpers behind `RollingNumber`.
public enum RollingNumbers {
    /// Builds a right-aligned column plan from one formatted string to another.
    ///
    /// Non-digit characters (currency signs, separators, minus signs) never roll, and leading
    /// spaces in the old value roll up from zero.
    public static func plan(from: String, to: String) -> RollingNumberPlan {
        let target = Array(to)
        let source = Array(from)
        let width = max(source.count, target.count)
        let paddedTarget = Array(repeating: Character(" "), count: width - target.count) + target
        let paddedSource = Array(repeating: Character(" "), count: width - source.count) + source
        let columns = zip(paddedSource, paddedTarget).map { old, new in
            let isDigit = new.isNumber
            let changed = isDigit && old != new
            return RollingNumberPlan.Column(
                from: old == " " ? nil : old,
                to: new,
                isDigit: changed
            )
        }
        return RollingNumberPlan(columns: columns, text: to)
    }

    /// The offset in line heights for a rolling column: 0 at the start, 1 at the end.
    public static func offset(for column: RollingNumberPlan.Column, progress: Double) -> Double {
        guard column.changes else { return 0 }
        return min(max(progress, 0), 1)
    }

    /// Formats a dollar amount from integer cents, for a till total.
    public static func dollars(cents: Int) -> String {
        let negative = cents < 0
        let absolute = abs(cents)
        let dollars = absolute / 100
        let remainder = absolute % 100
        let remainderText = remainder < 10 ? "0\(remainder)" : "\(remainder)"
        return "\(negative ? "-" : "")$\(dollars).\(remainderText)"
    }
}
