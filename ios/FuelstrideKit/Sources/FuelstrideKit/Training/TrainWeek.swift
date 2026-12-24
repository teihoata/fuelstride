import Foundation

/// The words and dates of the current plan week on the Train hero.
public enum TrainWeek {
    /// A one-word phase read from a plan week's free-text focus, for example "Base building" is
    /// "Base". Anything unrecognised reads as "Train".
    public static func phase(focus: String) -> String {
        let text = focus.lowercased()
        let table: [(keys: [String], word: String)] = [
            (["taper"], "Taper"),
            (["race", "event"], "Race"),
            (["cutback", "cut back", "recover", "deload", "easy week", "rest"], "Recover"),
            (["peak"], "Peak"),
            (["base"], "Base"),
            (["build"], "Build"),
            (["threshold", "speed", "sharpen", "interval"], "Sharpen")
        ]
        return table.first { entry in entry.keys.contains { text.contains($0) } }?.word ?? "Train"
    }

    /// The spoken headline, for example "Week 3. Build.".
    public static func statement(index: Int, focus: String) -> String {
        "Week \(index). \(phase(focus: focus))."
    }

    /// The week of the plan holding `today`, clamped to the first or last week outside the plan.
    /// A plan week is the seven days from its start date, whichever weekday that is.
    public static func current(of plan: TrainingPlan, today: String) -> PlanWeek? {
        let offset = TrainDates.days(from: plan.startDate, to: today) / 7
        let weeks = plan.weeks.sorted { $0.index < $1.index }
        guard !weeks.isEmpty else { return nil }
        return weeks[min(max(offset, 0), weeks.count - 1)]
    }

    /// The last day of the plan, once `today` is past it.
    public static func finishedOn(_ plan: TrainingPlan, today: String) -> String? {
        guard !plan.weeks.isEmpty else { return nil }
        let last = TrainDates.adding(days: plan.weeks.count * 7 - 1, to: plan.startDate)
        return today > last ? last : nil
    }

    /// The line above the headline, for example "Week 3 of 12 · 21/12 – 27/12".
    public static func eyebrow(index: Int, count: Int, today: String) -> String {
        let dates = TrainDates.weekDates(containing: today)
        guard let first = dates.first, let last = dates.last else {
            return "Week \(index) of \(count)"
        }
        return "Week \(index) of \(count) · \(TrainDates.dayMonth(first)) – \(TrainDates.dayMonth(last))"
    }
}

/// Calendar arithmetic on `YYYY-MM-DD` local dates, weeks starting on Monday.
public enum TrainDates {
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

    private static func text(_ date: Date) -> String {
        let parts = calendar.dateComponents([.year, .month, .day], from: date)
        return String(format: "%04d-%02d-%02d", parts.year ?? 0, parts.month ?? 0, parts.day ?? 0)
    }

    public static func adding(days: Int, to localDate: String) -> String {
        guard let start = date(localDate),
              let shifted = calendar.date(byAdding: .day, value: days, to: start)
        else {
            return localDate
        }
        return text(shifted)
    }

    public static func monday(of localDate: String) -> String {
        guard let day = date(localDate) else { return localDate }
        let sinceMonday = (calendar.component(.weekday, from: day) + 5) % 7
        return adding(days: -sinceMonday, to: localDate)
    }

    public static func weekDates(containing localDate: String) -> [String] {
        let start = monday(of: localDate)
        return (0..<7).map { adding(days: $0, to: start) }
    }

    /// Days from `start` to `end`, negative when `end` is earlier.
    public static func days(from start: String, to end: String) -> Int {
        guard let first = date(start), let last = date(end) else { return 0 }
        return calendar.dateComponents([.day], from: first, to: last).day ?? 0
    }

    /// The short `dd/mm` form.
    public static func dayMonth(_ localDate: String) -> String {
        let parts = localDate.split(separator: "-")
        guard parts.count == 3 else { return localDate }
        return "\(parts[2])/\(parts[1])"
    }

    /// The full weekday name, for example "Tuesday".
    public static func weekdayName(_ localDate: String) -> String {
        let names = ["Sunday", "Monday", "Tuesday", "Wednesday", "Thursday", "Friday", "Saturday"]
        guard let day = date(localDate) else { return "" }
        let index = calendar.component(.weekday, from: day) - 1
        return names.indices.contains(index) ? names[index] : ""
    }
}
