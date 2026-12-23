import Foundation

/// Which week to plan meals for.
public enum MealWeek: CaseIterable, Hashable, Sendable {
    case thisWeek
    case nextWeek

    public var title: String {
        switch self {
        case .thisWeek: "This week"
        case .nextWeek: "Next week"
        }
    }

    /// This week up to Wednesday, when most of it is still to come. From Thursday, next week:
    /// that is the one there is still time to shop for.
    public static func suggested(today: String) -> MealWeek {
        daysSinceMonday(today) <= 2 ? .thisWeek : .nextWeek
    }

    /// The Monday of the chosen week, as a local date (`YYYY-MM-DD`).
    public func weekStart(today: String) -> String {
        let offset = (self == .nextWeek ? 7 : 0) - Self.daysSinceMonday(today)
        guard let date = Self.date(today),
              let monday = Self.calendar.date(byAdding: .day, value: offset, to: date)
        else { return today }
        let parts = Self.calendar.dateComponents([.year, .month, .day], from: monday)
        return String(format: "%04d-%02d-%02d", parts.year ?? 0, parts.month ?? 0, parts.day ?? 0)
    }

    /// How many days of the chosen week are already over.
    public func passedDays(today: String) -> Int {
        self == .thisWeek ? Self.daysSinceMonday(today) : 0
    }

    // Plain calendar dates, so UTC keeps the arithmetic free of daylight saving.
    private static var calendar: Calendar {
        var calendar = Calendar(identifier: .gregorian)
        calendar.timeZone = TimeZone(secondsFromGMT: 0) ?? .current
        return calendar
    }

    private static func date(_ localDate: String) -> Date? {
        let parts = localDate.split(separator: "-").compactMap { Int($0) }
        guard parts.count == 3 else { return nil }
        return calendar.date(from: DateComponents(year: parts[0], month: parts[1], day: parts[2]))
    }

    private static func daysSinceMonday(_ localDate: String) -> Int {
        guard let date = date(localDate) else { return 0 }
        return (calendar.component(.weekday, from: date) + 5) % 7
    }
}

/// What to say when no week passed the server's checks. The server does not say which check
/// failed, so this names the person's own choices that narrow the recipe library. An allergy is
/// never one of them.
public enum MealWeekAdvice {
    public static func message(for preferences: MealPreferences) -> String {
        var choices: [String] = []
        if preferences.maxWeeknightMinutes < 60 {
            choices.append("a longer weeknight limit (now \(preferences.maxWeeknightMinutes) min)")
        }
        if !preferences.dislikes.isEmpty {
            choices.append("fewer dislikes")
        }
        if preferences.pattern != .omnivore {
            choices.append("a less strict dietary pattern")
        }
        var message = "The recipe library couldn't make a week that passed every check."
        if choices.isEmpty {
            message += " Try generating again."
        } else {
            message += " Try \(choices.joined(separator: ", or ")), then generate again."
        }
        if !preferences.allergens.isEmpty {
            message += " Keep your allergies as they are."
        }
        return message
    }
}
