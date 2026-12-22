import Foundation

public enum FormattingError: Error, Equatable, Sendable {
    case invalidLocalDate(String)
    case invalidDuration
    case invalidDistance
    case invalidEnergy
    case invalidDateTime(String)
}

public enum DistanceUnit: Sendable {
    case kilometres
    case miles
}

/// Formatting for en-NZ display: dates `dd/mm/yyyy`, durations, distance,
/// kilojoules or kilocalories, and New Zealand dollars.
public enum Formatters {
    /// Kilojoules in one kilocalorie (International Table calorie, 4.184 kJ).
    public static let kilojoulesPerKilocalorie = 4.184
    /// Kilometres in one international mile.
    public static let kilometresPerMile = 1.609344

    public static let pacificAuckland: TimeZone = {
        TimeZone(identifier: "Pacific/Auckland") ?? TimeZone(secondsFromGMT: 0) ?? .current
    }()

    /// Formats a `LocalDate` (`YYYY-MM-DD`) as `dd/mm/yyyy`.
    public static func formatDate(_ localDate: String) throws -> String {
        let parts = localDate.split(separator: "-", omittingEmptySubsequences: false)
        guard parts.count == 3,
              parts[0].count == 4,
              parts[1].count == 2,
              parts[2].count == 2,
              let year = Int(parts[0]),
              let month = Int(parts[1]),
              let day = Int(parts[2]),
              isValidDate(year: year, month: month, day: day)
        else {
            throw FormattingError.invalidLocalDate(localDate)
        }
        return String(format: "%02d/%02d/%04d", day, month, year)
    }

    /// Formats a moment in time as a `dd/mm/yyyy` date in Pacific/Auckland.
    public static func formatDate(_ date: Date) -> String {
        let formatter = DateFormatter()
        formatter.calendar = Calendar(identifier: .gregorian)
        formatter.locale = Locale(identifier: "en_NZ")
        formatter.timeZone = pacificAuckland
        formatter.dateFormat = "dd/MM/yyyy"
        return formatter.string(from: date)
    }

    /// Parses an ISO 8601 timestamp and formats it as `dd/mm/yyyy` in
    /// Pacific/Auckland.
    public static func formatDateTime(_ isoDateTime: String) throws -> String {
        guard let date = parseISODateTime(isoDateTime) else {
            throw FormattingError.invalidDateTime(isoDateTime)
        }
        return formatDate(date)
    }

    /// Parses an ISO 8601 UTC timestamp such as `2026-12-20T06:00:00Z`.
    public static func parseISODateTime(_ isoDateTime: String) -> Date? {
        let formatter = ISO8601DateFormatter()
        formatter.formatOptions = [.withInternetDateTime]
        if let date = formatter.date(from: isoDateTime) {
            return date
        }
        formatter.formatOptions = [.withInternetDateTime, .withFractionalSeconds]
        return formatter.date(from: isoDateTime)
    }

    /// Formats a duration in seconds compactly: `45s`, `12m 30s`, `1h 5m`,
    /// `2h 1m 9s`.
    public static func formatDuration(_ totalSeconds: Double) throws -> String {
        guard totalSeconds.isFinite, totalSeconds >= 0 else {
            throw FormattingError.invalidDuration
        }
        let total = Int(totalSeconds.rounded())
        let hours = total / 3600
        let minutes = (total % 3600) / 60
        let seconds = total % 60
        var parts: [String] = []
        if hours > 0 { parts.append("\(hours)h") }
        if minutes > 0 { parts.append("\(minutes)m") }
        if seconds > 0 || parts.isEmpty { parts.append("\(seconds)s") }
        return parts.joined(separator: " ")
    }

    /// Formats metres for en-NZ display. Metric shows metres under a kilometre
    /// and kilometres to two decimal places otherwise; miles always uses two
    /// decimal places.
    public static func formatDistance(_ metres: Double, unit: DistanceUnit = .kilometres) throws -> String {
        guard metres.isFinite, metres >= 0 else {
            throw FormattingError.invalidDistance
        }
        switch unit {
        case .miles:
            let miles = metres / 1000 / kilometresPerMile
            return String(format: "%.2f mi", miles)
        case .kilometres:
            if metres < 1000 {
                return "\(Int(metres.rounded())) m"
            }
            return String(format: "%.2f km", metres / 1000)
        }
    }

    /// Formats stored kilojoules as `kJ` (default) or converted `kcal`.
    public static func formatEnergy(
        kilojoules: Double,
        unit: EnergyUnit = .kJ,
        fractionDigits: Int = 0
    ) throws -> String {
        guard kilojoules.isFinite else {
            throw FormattingError.invalidEnergy
        }
        let value = unit == .kJ ? kilojoules : kilojoules / kilojoulesPerKilocalorie
        let formatter = NumberFormatter()
        formatter.locale = Locale(identifier: "en_NZ")
        formatter.numberStyle = .decimal
        formatter.minimumFractionDigits = 0
        formatter.maximumFractionDigits = fractionDigits
        let number = formatter.string(from: NSNumber(value: value))
            ?? String(format: "%.\(fractionDigits)f", value)
        return "\(number) \(unit == .kJ ? "kJ" : "kcal")"
    }

    /// Formats a fluid volume: litres with one decimal from 1 L up, whole millilitres below.
    public static func formatFluid(millilitres: Double) -> String {
        let whole = max(millilitres, 0).rounded()
        if whole >= 1000 {
            return String(format: "%.1f L", whole / 1000)
        }
        return "\(Int(whole)) ml"
    }

    /// Formats integer New Zealand cents as an en-NZ NZD amount, for example
    /// `$12.50`.
    public static func formatMoney(cents: Int) -> String {
        let formatter = NumberFormatter()
        formatter.locale = Locale(identifier: "en_NZ")
        formatter.numberStyle = .currency
        formatter.currencyCode = "NZD"
        return formatter.string(from: NSNumber(value: Double(cents) / 100))
            ?? String(format: "$%.2f", Double(cents) / 100)
    }

    private static func isValidDate(year: Int, month: Int, day: Int) -> Bool {
        guard (1...12).contains(month), day >= 1 else { return false }
        var components = DateComponents()
        components.year = year
        components.month = month
        components.day = 1
        components.timeZone = TimeZone(secondsFromGMT: 0)
        var calendar = Calendar(identifier: .gregorian)
        calendar.timeZone = TimeZone(secondsFromGMT: 0) ?? .current
        guard let first = calendar.date(from: components),
              let range = calendar.range(of: .day, in: .month, for: first)
        else {
            return false
        }
        return day <= range.count
    }
}
