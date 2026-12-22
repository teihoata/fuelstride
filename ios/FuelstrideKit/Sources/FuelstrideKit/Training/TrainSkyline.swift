import Foundation

/// One day of the week's load skyline.
public struct SkylineDay: Equatable, Sendable, Identifiable {
    public let date: String
    public let load: Double
    public let isRest: Bool
    public let isToday: Bool
    public let isFuture: Bool
    /// The status of the day's planned session, if it has one.
    public let status: PlannedWorkoutStatus?

    public var id: String { date }

    public init(
        date: String,
        load: Double,
        isRest: Bool,
        isToday: Bool,
        isFuture: Bool,
        status: PlannedWorkoutStatus? = nil
    ) {
        self.date = date
        self.load = load
        self.isRest = isRest
        self.isToday = isToday
        self.isFuture = isFuture
        self.status = status
    }

    /// What VoiceOver calls the day, for example "Tuesday 22, planned".
    public var spokenLabel: String {
        let dayNumber = Int(date.suffix(2)) ?? 0
        var parts = ["\(TrainDates.weekdayName(date)) \(dayNumber)"]
        if isToday {
            parts.append("today")
        }
        if let status {
            parts.append(status.rawValue)
        }
        return parts.joined(separator: ", ")
    }

    /// The single letter under the bar.
    public var letter: String {
        String(TrainDates.weekdayName(date).prefix(1))
    }
}

/// Builds the week's seven bars. Completed days use the server's daily load; planned days share the
/// plan week's planned load in proportion to duration and intensity. Display only.
public enum TrainSkyline {
    private static func effort(_ intensity: WorkoutIntensity) -> Double {
        switch intensity {
        case .recovery: 0.5
        case .easy: 0.65
        case .strength: 0.7
        case .steady: 0.75
        case .tempo: 0.85
        case .threshold: 1.0
        case .vo2: 1.15
        }
    }

    public static func days(
        today: String,
        week: PlanWeek?,
        dailyLoads: [String: Double],
        statuses: [String: PlannedWorkoutStatus]
    ) -> [SkylineDay] {
        let sessions = week?.days ?? []
        let totalEffort = sessions.reduce(0) { $0 + $1.durationMin * effort($1.intensity) }
        return TrainDates.weekDates(containing: today).map { date in
            let planned = sessions.filter { $0.date == date }
            let dayStatuses = planned.map { statuses[$0.id] ?? $0.status }
            let active = zip(planned, dayStatuses).filter { $0.1 == .planned || $0.1 == .done }
            let estimate = active.reduce(0.0) { sum, entry in
                let share = entry.0.durationMin * effort(entry.0.intensity)
                return sum + (totalEffort > 0 ? (week?.plannedLoad ?? 0) * share / totalEffort : 0)
            }
            let recorded = date <= today ? (dailyLoads[date] ?? 0) : 0
            let load: Double
            if recorded > 0 {
                load = recorded
            } else if date < today {
                load = dayStatuses.contains(.done) ? estimate : 0
            } else {
                load = estimate
            }
            let status = dayStatuses.contains(.planned) ? .planned : dayStatuses.first
            return SkylineDay(
                date: date,
                load: load,
                isRest: load <= 0 && planned.isEmpty,
                isToday: date == today,
                isFuture: date > today,
                status: status
            )
        }
    }
}
