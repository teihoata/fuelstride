import Foundation

/// What Today knows about the day when it picks its spoken headline.
public struct TodayStatementInput: Equatable, Sendable {
    /// Whether today's planned workout is marked done.
    public let isWorkoutDone: Bool
    /// The kind of day, or nil when neither a nutrition target nor a plan says.
    public let dayType: DayType?
    /// The readiness score, or nil when there is not enough data.
    public let readiness: Int?
    /// Whether there is an active training plan.
    public let hasActivePlan: Bool

    public init(isWorkoutDone: Bool, dayType: DayType?, readiness: Int?, hasActivePlan: Bool) {
        self.isWorkoutDone = isWorkoutDone
        self.dayType = dayType
        self.readiness = readiness
        self.hasActivePlan = hasActivePlan
    }
}

/// The statement on Today, from `docs/DESIGN_LANGUAGE.md` §9.1. Both apps use the same table and
/// the first match wins. A long day counts as a hard day.
public enum TodayStatement {
    /// The readiness below which a hard day says to go by feel.
    public static let goByFeelBelow = 50

    /// A session this long or longer makes the day a long day, as in `packages/core`.
    public static let longSessionMinutes = 90.0

    public static func text(for input: TodayStatementInput) -> String {
        if input.isWorkoutDone {
            return "Done. Refuel."
        }
        switch input.dayType {
        case .rest:
            return "Rest. You earned it."
        case .hard, .long:
            if let readiness = input.readiness, readiness < goByFeelBelow {
                return "Hard day planned. Go by feel."
            }
            return "Hard day. Eat for it."
        case .easy:
            return "Easy day. Keep it easy."
        case nil:
            return input.hasActivePlan ? "Ready when you are." : "No plan yet. Set a goal."
        }
    }

    /// The kind of day: the nutrition target's day type when there is one, otherwise worked out
    /// from the active plan's sessions for the date with the same rules the server uses.
    public static func dayType(target: DayType?, plan: TrainingPlan?, date: String) -> DayType? {
        if let target {
            return target
        }
        guard let plan else { return nil }
        let sessions = plan.weeks
            .flatMap(\.days)
            .filter { $0.date == date && $0.status != .skipped && $0.status != .moved }
        if sessions.isEmpty {
            return .rest
        }
        if sessions.contains(where: { $0.durationMin >= longSessionMinutes }) {
            return .long
        }
        return sessions.contains(where: isHard) ? .hard : .easy
    }

    private static func isHard(_ workout: PlannedWorkout) -> Bool {
        if workout.sport == .hiit {
            return true
        }
        switch workout.intensity {
        case .tempo, .threshold, .vo2, .strength: return true
        case .recovery, .easy, .steady: return false
        }
    }
}

/// Small pure rules for what Today shows.
public enum TodayRules {
    /// The hour of the day after which each meal is no longer the next one.
    private static let mealCutoffHours: [(slot: MealSlot, hour: Int)] = [
        (.breakfast, 10), (.lunch, 14), (.snack, 17), (.dinner, 22)
    ]

    /// The next meal still to come among today's slots, or nil once they have all passed.
    public static func nextMeal(among slots: [MealSlot], hour: Int) -> MealSlot? {
        mealCutoffHours.first { slots.contains($0.slot) && hour < $0.hour }?.slot
    }

    /// What VoiceOver says for Today's hero, in the order it is seen.
    public static func heroSummary(
        date: String,
        readiness: Int?,
        stats: [String] = [],
        statement: String
    ) -> String {
        let score = readiness.map { "Readiness \($0) of 100" } ?? "Readiness not available yet"
        let readings = stats.isEmpty ? "" : " \(stats.joined(separator: ", "))."
        return "\(date). \(score).\(readings) \(statement)"
    }

    /// Up to two initials from a display name, for the avatar.
    public static func initials(_ name: String?) -> String? {
        let words = (name ?? "").split(whereSeparator: \.isWhitespace)
        guard let first = words.first?.first else { return nil }
        let last = words.count > 1 ? words.last?.first : nil
        return [first, last].compactMap { $0 }.map { String($0).uppercased() }.joined()
    }
}
