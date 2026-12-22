import Foundation

/// Reads the values an export writes: dates with their own UTC offset, and numbers in whatever
/// units the person's Health app is set to.
enum HealthExportValues {
    /// `2026-03-15 07:00:00 +1300`, as seconds since 1970.
    static func epoch(_ text: String?) -> Double? {
        guard let text else { return nil }
        let bytes = Array(text.utf8)
        guard bytes.count == 25 else { return nil }
        func number(_ from: Int, _ count: Int) -> Int? {
            var value = 0
            for byte in bytes[from..<from + count] {
                guard byte >= 48, byte <= 57 else { return nil }
                value = value * 10 + Int(byte - 48)
            }
            return value
        }
        guard let year = number(0, 4), let month = number(5, 2), let day = number(8, 2),
              let hour = number(11, 2), let minute = number(14, 2), let second = number(17, 2),
              let offsetHours = number(21, 2), let offsetMinutes = number(23, 2),
              (1...12).contains(month), (1...31).contains(day), hour < 24, minute < 60, second < 61,
              bytes[20] == UInt8(ascii: "+") || bytes[20] == UInt8(ascii: "-")
        else { return nil }
        // Days since 1970 in the proleptic Gregorian calendar (Howard Hinnant's days_from_civil).
        let shifted = month > 2 ? year : year - 1
        let era = shifted / 400
        let yearOfEra = shifted - era * 400
        let dayOfYear = (153 * (month > 2 ? month - 3 : month + 9) + 2) / 5 + day - 1
        let dayOfEra = yearOfEra * 365 + yearOfEra / 4 - yearOfEra / 100 + dayOfYear
        let days = era * 146_097 + dayOfEra - 719_468
        let sign = bytes[20] == UInt8(ascii: "-") ? -1 : 1
        let offset = sign * (offsetHours * 3600 + offsetMinutes * 60)
        return Double(days * 86_400 + hour * 3600 + minute * 60 + second - offset)
    }

    static func number(_ text: String?) -> Double? {
        guard let text, let value = Double(text), value.isFinite else { return nil }
        return value
    }

    static func kilocalories(_ value: Double, unit: String?) -> Double? {
        switch unit {
        case "kcal", "Cal": value
        case "kJ": value / HealthMapper.kilojoulesPerKilocalorie
        case "cal": value / 1000
        default: nil
        }
    }

    static func metres(_ value: Double, unit: String?) -> Double? {
        switch unit {
        case "m": value
        case "km": value * 1000
        case "mi": value * 1609.344
        case "yd": value * 0.9144
        case "ft": value * 0.3048
        default: nil
        }
    }

    static func kilograms(_ value: Double, unit: String?) -> Double? {
        switch unit {
        case "kg": value
        case "lb": value * 0.453_592_37
        case "st": value * 6.350_293_18
        case "g": value / 1000
        default: nil
        }
    }

    static func seconds(_ value: Double, unit: String?) -> Double? {
        switch unit {
        case "min", nil: value * 60
        case "s": value
        case "hr", "h": value * 3600
        default: nil
        }
    }

    /// Body fat as a fraction. The export writes a fraction with the unit `%`; a value over 1 can
    /// only be a percentage.
    static func fraction(_ value: Double) -> Double {
        value > 1 ? value / 100 : value
    }
}
