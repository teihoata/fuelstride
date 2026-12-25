import Foundation

/// What the refuel card is saying: amounts to eat, or that the next meal covers it.
public enum RefuelStage: Equatable, Sendable {
    case amounts
    case nextMeal
}

/// What Today knows about the day when it picks its spoken headline.
public struct TodayStatementInput: Equatable, Sendable {
    /// Whether today's training is done, planned or not.
    public let isWorkoutDone: Bool
    /// The kind of day, or nil when neither a nutrition target nor a plan says.
    public let dayType: DayType?
    /// The readiness score, or nil when there is not enough data.
    public let readiness: Int?
    /// Whether there is an active training plan.
    public let hasActivePlan: Bool
    /// What the refuel card is saying, or nil while there is none.
    public let refuel: RefuelStage?

    public init(
        isWorkoutDone: Bool,
        dayType: DayType?,
        readiness: Int?,
        hasActivePlan: Bool,
        refuel: RefuelStage? = nil
    ) {
        self.refuel = refuel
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
        switch input.refuel {
        case .amounts?: return "Done. Refuel."
        case .nextMeal?: return "Done. Eat as usual."
        case nil: break
        }
        if input.isWorkoutDone {
            return "Done. Recover well."
        }
        switch input.dayType {
        case .rest:
            // A day only reads as rest inside an active plan.
            return input.hasActivePlan ? "Rest. You earned it." : "No plan yet. Build one."
        case .hard, .long:
            if let readiness = input.readiness, readiness < goByFeelBelow {
                return "Hard day planned. Go by feel."
            }
            return "Hard day. Eat for it."
        case .easy:
            return "Easy day. Keep it easy."
        case nil:
            return input.hasActivePlan ? "Ready when you are." : "No plan yet. Build one."
        }
    }

    /// Whether today's training is done: a session marked done, or any finished workout, planned or
    /// not. A session still to come today means it is not.
    public static func isDone(plannedToday: [PlannedWorkoutStatus], hasFinishedWorkout: Bool) -> Bool {
        !plannedToday.contains(.planned) && (hasFinishedWorkout || plannedToday.contains(.done))
    }

    /// The kind of day: worked out from the active plan's sessions for the date with the same rules
    /// the server uses; with no session, the nutrition target's day type. A date in a plan with
    /// neither is a rest day. Without a plan there are no rest days, so a target of rest says nothing.
    public static func dayType(target: DayType?, plan: TrainingPlan?, date: String) -> DayType? {
        let sessions = (plan?.weeks ?? [])
            .flatMap(\.days)
            .filter { $0.date == date && $0.status != .skipped && $0.status != .moved }
        if sessions.isEmpty {
            if plan == nil {
                return target == .rest ? nil : target
            }
            return target ?? .rest
        }
        if sessions.contains(where: { $0.durationMin >= longSessionMinutes }) {
            return .long
        }
        return sessions.contains(where: isHard) ? .hard : .easy
    }

    /// True once the server has said there is no active plan: not while loading, offline or failing.
    public static func isNoPlan(_ state: Loadable<TrainingPlan>?) -> Bool {
        switch state {
        case .empty?: true
        case .error(.api(let error))?: error.code == .notFound
        default: false
        }
    }

    private static func isHard(_ workout: PlannedWorkout) -> Bool {
        // A plan marks a race by its title; it has no intensity of its own.
        let isRace = workout.title.range(of: #"\brace\b"#, options: [.regularExpression, .caseInsensitive]) != nil
        if workout.sport == .hiit || isRace {
            return true
        }
        switch workout.intensity {
        case .tempo, .threshold, .vo2, .strength: return true
        case .recovery, .easy, .steady: return false
        }
    }
}

/// A reading beside the readiness gauge: what is shown and what VoiceOver says.
public struct HeroReading: Equatable, Sendable {
    public let value: String
    public let spoken: String
}

/// Small pure rules for what Today shows.
public enum TodayRules {
    /// The hour of the day after which each meal is no longer the next one.
    private static let mealCutoffHours: [(slot: MealSlot, hour: Int)] = [
        (.breakfast, 10), (.lunch, 14), (.snack, 17), (.dinner, 21)
    ]

    /// The next meal still to come among today's slots, or nil once they have all passed.
    public static func nextMeal(among slots: [MealSlot], hour: Int) -> MealSlot? {
        mealCutoffHours.first { slots.contains($0.slot) && hour < $0.hour }?.slot
    }

    /// How many days before today the HRV baseline covers.
    public static let hrvBaselineDays = 28

    /// The day the HRV baseline starts, or `today` itself if it is not a date.
    public static func hrvBaselineStart(today: String) -> String {
        let calendar = OnboardingDates.calendar()
        guard let date = OnboardingDates.date(fromLocalDate: today, calendar: calendar),
              let start = calendar.date(byAdding: .day, value: -hrvBaselineDays, to: date)
        else {
            return today
        }
        return OnboardingDates.localDateString(from: start, calendar: calendar)
    }

    /// Last night's sleep for the hero, such as "7 h 42".
    /// Ends text that is about to be followed by another sentence.
    public static func sentence(_ text: String) -> String {
        let ends = text.last.map { ".!?".contains($0) } ?? true
        return ends ? text : "\(text)."
    }

    public static func sleepReading(seconds: Double) -> HeroReading {
        let total = Int((seconds / 60).rounded())
        let hours = total / 60
        let minutes = total % 60
        let padded = minutes < 10 ? "0\(minutes)" : "\(minutes)"
        return HeroReading(value: "\(hours) h \(padded)", spoken: "Sleep \(hours) hours \(minutes) minutes")
    }

    /// Today's HRV as the change against the mean of the earlier readings, or the reading itself
    /// when there are none.
    public static func hrvReading(today: Double, earlier: [Double]) -> HeroReading {
        if earlier.isEmpty {
            let value = Int(today.rounded())
            return HeroReading(value: "\(value) ms", spoken: "HRV \(value) milliseconds")
        }
        let change = Int((today - earlier.reduce(0, +) / Double(earlier.count)).rounded())
        if change == 0 {
            return HeroReading(value: "0 ms", spoken: "HRV the same as your recent average")
        }
        let direction = change > 0 ? "above" : "below"
        return HeroReading(
            value: change > 0 ? "+\(change) ms" : "\(change) ms",
            spoken: "HRV \(abs(change)) milliseconds \(direction) your recent average"
        )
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
