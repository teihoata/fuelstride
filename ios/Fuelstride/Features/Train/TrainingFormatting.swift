import Foundation
import FuelstrideKit

/// Display formatting shared by the Today and Train screens. The app formats and displays;
/// server-computed figures arrive already calculated.
enum TrainingFormat {
    static func todayLocalDate(now: Date) -> String {
        localDate(from: now)
    }

    static func localDate(from date: Date) -> String {
        var calendar = Calendar(identifier: .gregorian)
        calendar.timeZone = Formatters.pacificAuckland
        let parts = calendar.dateComponents([.year, .month, .day], from: date)
        guard let year = parts.year, let month = parts.month, let day = parts.day else {
            return ""
        }
        return String(format: "%04d-%02d-%02d", year, month, day)
    }

    static func localDate(fromISO iso: String) -> String? {
        guard let date = Formatters.parseISODateTime(iso) else { return nil }
        return localDate(from: date)
    }

    static func dateText(_ localDate: String) -> String {
        (try? Formatters.formatDate(localDate)) ?? localDate
    }

    static func dateTimeText(_ iso: String) -> String? {
        guard let date = Formatters.parseISODateTime(iso) else { return nil }
        var calendar = Calendar(identifier: .gregorian)
        calendar.timeZone = Formatters.pacificAuckland
        let parts = calendar.dateComponents([.hour, .minute], from: date)
        guard let hour = parts.hour, let minute = parts.minute else { return nil }
        let displayHour = hour % 12 == 0 ? 12 : hour % 12
        let suffix = hour < 12 ? "am" : "pm"
        let time = String(format: "%d:%02d %@", displayHour, minute, suffix)
        return "\(Formatters.formatDate(date)) at \(time)"
    }

    static func greeting(for date: Date, name: String?) -> String {
        var calendar = Calendar(identifier: .gregorian)
        calendar.timeZone = Formatters.pacificAuckland
        let hour = calendar.component(.hour, from: date)
        let salutation: String
        if (5..<12).contains(hour) {
            salutation = "Good morning"
        } else if (12..<17).contains(hour) {
            salutation = "Good afternoon"
        } else {
            salutation = "Good evening"
        }
        guard let name else { return salutation }
        let trimmed = name.trimmingCharacters(in: .whitespacesAndNewlines)
        guard !trimmed.isEmpty else { return salutation }
        let first = trimmed.split(separator: " ").first.map(String.init) ?? trimmed
        return "\(salutation), \(first)"
    }

    static func addDays(_ days: Int, to localDate: String) -> String {
        guard let date = utcDate(from: localDate) else { return localDate }
        var calendar = Calendar(identifier: .gregorian)
        calendar.timeZone = TimeZone(secondsFromGMT: 0) ?? .current
        guard let shifted = calendar.date(byAdding: .day, value: days, to: date) else {
            return localDate
        }
        return utcString(from: shifted, calendar: calendar)
    }

    static func weekStart(of localDate: String) -> String {
        guard let date = utcDate(from: localDate) else { return localDate }
        var calendar = Calendar(identifier: .gregorian)
        calendar.timeZone = TimeZone(secondsFromGMT: 0) ?? .current
        let weekday = calendar.component(.weekday, from: date)
        let daysSinceMonday = (weekday + 5) % 7
        guard let monday = calendar.date(byAdding: .day, value: -daysSinceMonday, to: date) else {
            return localDate
        }
        return utcString(from: monday, calendar: calendar)
    }

    static func weekDates(containing localDate: String) -> [String] {
        let start = weekStart(of: localDate)
        return (0..<7).map { addDays($0, to: start) }
    }

    static func weekdayShort(_ localDate: String) -> String {
        let names = ["Sun", "Mon", "Tue", "Wed", "Thu", "Fri", "Sat"]
        guard let date = utcDate(from: localDate) else { return "" }
        var calendar = Calendar(identifier: .gregorian)
        calendar.timeZone = TimeZone(secondsFromGMT: 0) ?? .current
        let index = calendar.component(.weekday, from: date) - 1
        return names.indices.contains(index) ? names[index] : ""
    }

    static func dayNumber(_ localDate: String) -> Int {
        guard let date = utcDate(from: localDate) else { return 0 }
        var calendar = Calendar(identifier: .gregorian)
        calendar.timeZone = TimeZone(secondsFromGMT: 0) ?? .current
        return calendar.component(.day, from: date)
    }

    private static let sourceLabels: [SourceId: String] = [
        .appleHealth: "Apple Health",
        .healthConnect: "Health Connect",
        .strava: "Strava",
        .garmin: "Garmin",
        .oura: "Oura",
        .whoop: "WHOOP",
        .polar: "Polar",
        .withings: "Withings",
        .googleHealth: "Google Health",
        .fileImport: "File import",
        .manual: "Manual"
    ]

    private static let sportLabels: [Sport: String] = [
        .run: "Run",
        .trailRun: "Trail run",
        .ride: "Ride",
        .virtualRide: "Virtual ride",
        .swim: "Swim",
        .openWaterSwim: "Open water swim",
        .walk: "Walk",
        .hike: "Hike",
        .row: "Row",
        .strength: "Strength",
        .yoga: "Yoga",
        .pilates: "Pilates",
        .hiit: "HIIT",
        .ski: "Ski",
        .paddle: "Paddle",
        .teamSport: "Team sport",
        .other: "Workout"
    ]

    static func sourceLabel(_ source: SourceId) -> String {
        sourceLabels[source] ?? source.rawValue
    }

    static func sportLabel(_ sport: Sport) -> String {
        sportLabels[sport] ?? sport.rawValue
    }

    static func intensityLabel(_ intensity: WorkoutIntensity) -> String {
        switch intensity {
        case .recovery: "Recovery"
        case .easy: "Easy"
        case .steady: "Steady"
        case .tempo: "Tempo"
        case .threshold: "Threshold"
        case .vo2: "VO2"
        case .strength: "Strength"
        }
    }

    static func plannedStatusLabel(_ status: PlannedWorkoutStatus) -> String {
        switch status {
        case .planned: "Planned"
        case .done: "Done"
        case .skipped: "Skipped"
        case .moved: "Moved"
        }
    }

    static func attribution(for workout: Workout) -> String {
        var parts: [String] = []
        if let app = workout.originApp, !app.isEmpty {
            parts.append(app)
        } else {
            parts.append(sourceLabel(workout.source))
        }
        if let device = workout.originDevice, !device.isEmpty {
            parts.append(device)
        }
        return parts.joined(separator: " · ")
    }

    static func durationText(seconds: Double) -> String {
        (try? Formatters.formatDuration(seconds)) ?? "\(Int(seconds))s"
    }

    static func distanceText(meters: Double) -> String {
        (try? Formatters.formatDistance(meters)) ?? "\(Int(meters)) m"
    }

    static func durationMinutesText(minutes: Double) -> String {
        let total = Int(minutes.rounded())
        let hours = total / 60
        let remainder = total % 60
        if hours > 0 && remainder > 0 {
            return "\(hours)h \(remainder)m"
        }
        if hours > 0 {
            return "\(hours)h"
        }
        return "\(remainder) min"
    }

    static func energyText(kilojoules: Double, unit: EnergyUnit) -> String {
        (try? Formatters.formatEnergy(kilojoules: kilojoules, unit: unit)) ?? "\(Int(kilojoules)) kJ"
    }

    static func sleepText(seconds: Double) -> String {
        (try? Formatters.formatDuration(seconds)) ?? "\(Int(seconds))s"
    }

    static func number(_ value: Double) -> String {
        DesignFormat.number(value)
    }

    private static func utcDate(from localDate: String) -> Date? {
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
        var calendar = Calendar(identifier: .gregorian)
        calendar.timeZone = TimeZone(secondsFromGMT: 0) ?? .current
        return calendar.date(from: components)
    }

    private static func utcString(from date: Date, calendar: Calendar) -> String {
        let parts = calendar.dateComponents([.year, .month, .day], from: date)
        guard let year = parts.year, let month = parts.month, let day = parts.day else {
            return ""
        }
        return String(format: "%04d-%02d-%02d", year, month, day)
    }
}
