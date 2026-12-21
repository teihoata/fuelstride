import Foundation

/// Calendar helpers for the onboarding drafts. Dates are LocalDate strings in Pacific/Auckland.
public enum OnboardingDates {
    /// The Gregorian calendar in the given time zone, Pacific/Auckland by default.
    public static func calendar(timeZone: TimeZone = Formatters.pacificAuckland) -> Calendar {
        var calendar = Calendar(identifier: .gregorian)
        calendar.timeZone = timeZone
        return calendar
    }

    /// Formats a date as `YYYY-MM-DD` in the calendar's time zone.
    public static func localDateString(from date: Date, calendar: Calendar = OnboardingDates.calendar()) -> String {
        let parts = calendar.dateComponents([.year, .month, .day], from: date)
        let year = parts.year ?? 0
        let month = parts.month ?? 0
        let day = parts.day ?? 0
        return String(format: "%04d-%02d-%02d", year, month, day)
    }

    /// Parses a valid `YYYY-MM-DD` date, returning nil for impossible dates like 2026-02-30.
    public static func date(fromLocalDate localDate: String, calendar: Calendar = OnboardingDates.calendar()) -> Date? {
        let parts = localDate.split(separator: "-", omittingEmptySubsequences: false)
        guard parts.count == 3,
              parts[0].count == 4,
              parts[1].count == 2,
              parts[2].count == 2,
              let year = Int(parts[0]),
              let month = Int(parts[1]),
              let day = Int(parts[2])
        else {
            return nil
        }
        var components = DateComponents()
        components.calendar = calendar
        components.timeZone = calendar.timeZone
        components.year = year
        components.month = month
        components.day = day
        guard let date = calendar.date(from: components) else { return nil }
        guard localDateString(from: date, calendar: calendar) == localDate else { return nil }
        return date
    }

    /// The calendar year of a moment, in Pacific/Auckland.
    public static func currentYear(now: Date = Date(), calendar: Calendar = OnboardingDates.calendar()) -> Int {
        calendar.component(.year, from: now)
    }

    /// Today's LocalDate in Pacific/Auckland.
    public static func today(now: Date = Date(), calendar: Calendar = OnboardingDates.calendar()) -> String {
        localDateString(from: now, calendar: calendar)
    }
}
