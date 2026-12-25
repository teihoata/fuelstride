import Foundation

/// What to eat and drink after today's workout, as the card on Today says it. The numbers are the
/// server's; this only puts them into words, the same words as on Android.
public struct RefuelCard: Equatable, Sendable {
    public struct Amounts: Equatable, Sendable {
        public let carbsG: Int
        public let proteinG: Int
        public let fluid: String

        public init(carbsG: Int, proteinG: Int, fluid: String) {
            self.carbsG = carbsG
            self.proteinG = proteinG
            self.fluid = fluid
        }
    }

    /// Where the card's second action goes.
    public enum Step: Equatable, Sendable {
        case openFuel
        case askCoach
    }

    public let eyebrow: String
    /// Nil after a light session, which the next meal covers.
    public let amounts: Amounts?
    public let reason: String
    public let mealLine: String?
    public let weightLine: String?
    public let step: Step
    /// When the card steps down by itself.
    public let eatBy: Date

    public init(
        eyebrow: String,
        amounts: Amounts?,
        reason: String,
        mealLine: String? = nil,
        weightLine: String? = nil,
        step: Step,
        eatBy: Date
    ) {
        self.eyebrow = eyebrow
        self.amounts = amounts
        self.reason = reason
        self.mealLine = mealLine
        self.weightLine = weightLine
        self.step = step
        self.eatBy = eatBy
    }

    /// Nil once the window has passed or the person said they have eaten since the workout. A saved
    /// copy read offline goes by the same rules.
    public init?(
        guidance: RefuelGuidance?,
        now: Date,
        eatenAt: Date?,
        timeZone: TimeZone = Formatters.pacificAuckland
    ) {
        guard let guidance,
              let finished = Formatters.parseISODateTime(guidance.finishedAt),
              let eatBy = Formatters.parseISODateTime(guidance.eatBy),
              now < eatBy
        else {
            return nil
        }
        if let eatenAt, eatenAt > finished { return nil }
        self.eatBy = eatBy
        amounts = guidance.amounts.map {
            Amounts(
                carbsG: Int($0.carbsG.rounded()),
                proteinG: Int($0.proteinG.rounded()),
                fluid: Formatters.formatFluid(millilitres: $0.fluidMl)
            )
        }
        eyebrow = guidance.amounts == nil ? "Refuel" : "Eat by \(Self.clockTime(eatBy, timeZone))"
        let again = guidance.anotherSessionToday ? " You train again today, so eat soon." : ""
        reason = "After your \(Self.session(guidance)).\(again)"
        mealLine = Self.mealLine(guidance)
        weightLine = guidance.amounts != nil && !guidance.weightKnown
            ? "Based on a typical weight. Add yours in Settings."
            : nil
        step = guidance.nextMealCovers || guidance.amounts == nil ? .openFuel : .askCoach
    }

    public var stage: RefuelStage {
        amounts == nil ? .nextMeal : .amounts
    }

    /// What VoiceOver says for the amounts.
    public var spokenAmounts: String? {
        amounts.map {
            "\(eyebrow): \($0.carbsG) grams of carbs, \($0.proteinG) grams of protein and \($0.fluid) of fluid."
        }
    }

    private static func mealLine(_ guidance: RefuelGuidance) -> String? {
        guard let meal = guidance.nextMeal else {
            return guidance.amounts == nil ? nil : "No planned meal in time. The coach can suggest something."
        }
        let slot = meal.slot.rawValue
        if guidance.amounts == nil {
            return "Next: \(slot), \(portion(meal))."
        }
        let name = slot.prefix(1).uppercased() + slot.dropFirst()
        if guidance.nextMealCovers {
            return "\(name) covers it: \(portion(meal))."
        }
        let carbs = Int(meal.carbsG.rounded())
        let protein = Int(meal.proteinG.rounded())
        return "\(name) falls short: \(portion(meal)) has \(carbs) g carbs and \(protein) g protein."
    }

    private static func portion(_ meal: RefuelMeal) -> String {
        guard meal.servings != 1 else { return meal.title }
        let isWhole = meal.servings == meal.servings.rounded()
        let count = isWhole ? String(Int(meal.servings)) : String(meal.servings)
        return "\(count) servings of \(meal.title)"
    }

    private static func clockTime(_ date: Date, _ timeZone: TimeZone) -> String {
        var calendar = Calendar(identifier: .gregorian)
        calendar.timeZone = timeZone
        let hour = calendar.component(.hour, from: date)
        let minute = calendar.component(.minute, from: date)
        let padded = minute < 10 ? "0\(minute)" : "\(minute)"
        return "\(hour % 12 == 0 ? 12 : hour % 12):\(padded) \(hour < 12 ? "am" : "pm")"
    }

    /// "hard 52 min run": the length and effort the amounts come from.
    private static func session(_ guidance: RefuelGuidance) -> String {
        let total = Int(guidance.durationMin.rounded())
        var parts: [String] = []
        switch guidance.effort {
        case .easy: parts.append("easy")
        case .moderate: break
        case .hard: parts.append("hard")
        }
        if total >= 60 { parts.append("\(total / 60) h") }
        if total % 60 > 0 || total == 0 { parts.append("\(total % 60) min") }
        parts.append(noun(guidance.sport))
        return parts.joined(separator: " ")
    }

    private static func noun(_ sport: Sport) -> String {
        let nouns: [Sport: String] = [
            .run: "run", .trailRun: "run", .ride: "ride", .virtualRide: "ride", .swim: "swim",
            .openWaterSwim: "swim", .walk: "walk", .hike: "hike", .row: "row",
            .strength: "strength session", .yoga: "yoga session", .pilates: "Pilates session",
            .hiit: "HIIT session", .ski: "ski", .paddle: "paddle", .teamSport: "game"
        ]
        return nouns[sport] ?? "workout"
    }
}

/// Remembers when the person last said they had eaten after a workout. It stays on this phone: the
/// server has no record of meals eaten.
public protocol RefuelMarks: Sendable {
    func eatenAt() -> Date?
    func markEaten(at date: Date)
}

public struct DefaultsRefuelMarks: RefuelMarks {
    private let suiteName: String?
    private let key = "refuel.eatenAt"

    public init(suiteName: String? = nil) {
        self.suiteName = suiteName
    }

    private var defaults: UserDefaults {
        suiteName.flatMap(UserDefaults.init(suiteName:)) ?? .standard
    }

    public func eatenAt() -> Date? {
        defaults.object(forKey: key) as? Date
    }

    public func markEaten(at date: Date) {
        defaults.set(date, forKey: key)
    }
}
