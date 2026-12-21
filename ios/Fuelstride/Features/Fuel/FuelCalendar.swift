import Foundation
import FuelstrideKit

/// Calendar arithmetic for local dates (`YYYY-MM-DD`) in Pacific/Auckland.
enum FuelCalendar {
    static let timeZone: TimeZone = {
        TimeZone(identifier: "Pacific/Auckland")
            ?? TimeZone(secondsFromGMT: 0)
            ?? TimeZone.current
    }()

    private static func calendar() -> Calendar {
        var calendar = Calendar(identifier: .gregorian)
        calendar.timeZone = timeZone
        calendar.locale = Locale(identifier: "en_NZ")
        return calendar
    }

    /// Today's local date for the supplied moment.
    static func today(now: Date = Date()) -> String {
        localDate(from: now)
    }

    /// Adds calendar days to a local date, keeping the result a local date.
    static func addDays(_ days: Int, to date: String) -> String {
        guard let base = parseDate(date),
              let shifted = calendar().date(byAdding: .day, value: days, to: base)
        else {
            return date
        }
        return localDate(from: shifted)
    }

    /// The Monday that starts the week containing the date.
    static func weekStart(for date: String) -> String {
        guard let base = parseDate(date) else { return date }
        let weekday = calendar().component(.weekday, from: base)
        let daysSinceMonday = (weekday + 5) % 7
        return addDays(-daysSinceMonday, to: date)
    }

    /// The seven local dates from Monday to Sunday.
    static func weekDates(from weekStart: String) -> [String] {
        (0..<7).map { addDays($0, to: weekStart) }
    }

    /// The short weekday name, for example `Mon`.
    static func weekdayShort(_ date: String) -> String {
        guard let base = parseDate(date) else { return "" }
        let formatter = DateFormatter()
        formatter.calendar = Calendar(identifier: .gregorian)
        formatter.locale = Locale(identifier: "en_NZ")
        formatter.timeZone = timeZone
        formatter.dateFormat = "EEE"
        return formatter.string(from: base)
    }

    /// The day of the month.
    static func dayNumber(_ date: String) -> Int {
        guard let base = parseDate(date) else { return 0 }
        return calendar().component(.day, from: base)
    }

    /// Formats a local date as `dd/mm/yyyy`.
    static func displayDate(_ date: String) -> String {
        (try? Formatters.formatDate(date)) ?? date
    }

    private static func parseDate(_ localDate: String) -> Date? {
        let parts = localDate.split(separator: "-", omittingEmptySubsequences: false)
        guard parts.count == 3,
              let year = Int(parts[0]),
              let month = Int(parts[1]),
              let day = Int(parts[2])
        else {
            return nil
        }
        var components = DateComponents()
        components.year = year
        components.month = month
        components.day = day
        components.hour = 12
        return calendar().date(from: components)
    }

    private static func localDate(from date: Date) -> String {
        let components = calendar().dateComponents([.year, .month, .day], from: date)
        guard let year = components.year,
              let month = components.month,
              let day = components.day
        else {
            return ""
        }
        return String(format: "%04d-%02d-%02d", year, month, day)
    }
}
