import Foundation

/// What a finding is about, which decides its colour.
public enum ReviewArea: String, Codable, CaseIterable, Sendable {
    case training
    case recovery
    case food
}

public enum ReviewUnit: String, Codable, CaseIterable, Sendable {
    case sessions
    case percentChange = "percent_change"
    case points
    case kgChange = "kg_change"
    case days
    case cents
}

public enum ReviewAction: String, Codable, CaseIterable, Sendable {
    case planMeals = "plan_meals"
    case askCoach = "ask_coach"
}

public enum ReviewGroceryBasis: String, Codable, CaseIterable, Sendable {
    case receipts
    case estimate
}

public struct ReviewFigure: Codable, Equatable, Sendable {
    public let value: Double
    public let unit: ReviewUnit
    public let outOf: Int?

    public init(value: Double, unit: ReviewUnit, outOf: Int? = nil) {
        self.value = value
        self.unit = unit
        self.outOf = outOf
    }

    enum CodingKeys: String, CodingKey, CaseIterable, StrictCodingKey {
        case value, unit, outOf
    }
}

/// One plain finding, in the server's words. `figure` is absent where a number would read as blame.
public struct ReviewFinding: Codable, Equatable, Sendable {
    public let rule: String
    public let area: ReviewArea
    public let title: String
    public let detail: String
    public let figure: ReviewFigure?

    enum CodingKeys: String, CodingKey, CaseIterable, StrictCodingKey {
        case rule, area, title, detail, figure
    }
}

/// The one suggestion for the week starting `weekStart`. `message` is what to put to the coach.
public struct ReviewSuggestion: Codable, Equatable, Sendable {
    public let action: ReviewAction
    public let title: String
    public let detail: String
    public let weekStart: String
    public let message: String?

    enum CodingKeys: String, CodingKey, CaseIterable, StrictCodingKey {
        case action, title, detail, weekStart, message
    }
}

public struct ReviewTraining: Codable, Equatable, Sendable {
    public let plannedSessions: Int
    public let doneSessions: Int
    public let recordedSessions: Int
    public let minutes: Int
    public let load: Double
    public let usualLoad: Double?
    public let loadChangePct: Int?

    enum CodingKeys: String, CodingKey, CaseIterable, StrictCodingKey {
        case plannedSessions, doneSessions, recordedSessions, minutes, load, usualLoad, loadChangePct
    }
}

public struct ReviewFitness: Codable, Equatable, Sendable {
    public let fitness: Double
    public let fitnessChange: Double
    public let fatigue: Double

    enum CodingKeys: String, CodingKey, CaseIterable, StrictCodingKey {
        case fitness, fitnessChange, fatigue
    }
}

public struct ReviewReadiness: Codable, Equatable, Sendable {
    public let average: Int
    public let days: Int

    enum CodingKeys: String, CodingKey, CaseIterable, StrictCodingKey {
        case average, days
    }
}

public struct ReviewWeight: Codable, Equatable, Sendable {
    public let weightKg: Double
    public let changeKg: Double

    enum CodingKeys: String, CodingKey, CaseIterable, StrictCodingKey {
        case weightKg, changeKg
    }
}

public struct ReviewMeals: Codable, Equatable, Sendable {
    public let plannedMeals: Int
    public let plannedDays: Int

    enum CodingKeys: String, CodingKey, CaseIterable, StrictCodingKey {
        case plannedMeals, plannedDays
    }
}

public struct ReviewGroceries: Codable, Equatable, Sendable {
    public let basis: ReviewGroceryBasis
    public let cents: Int
    public let unpricedItems: Int
    public let budgetCents: Int?

    enum CodingKeys: String, CodingKey, CaseIterable, StrictCodingKey {
        case basis, cents, unpricedItems, budgetCents
    }
}

public struct ReviewLoadWeek: Codable, Equatable, Sendable {
    public let weekStart: String
    public let load: Double

    enum CodingKeys: String, CodingKey, CaseIterable, StrictCodingKey {
        case weekStart, load
    }
}

public struct ReviewReadinessDay: Codable, Equatable, Sendable {
    public let date: String
    public let score: Int

    enum CodingKeys: String, CodingKey, CaseIterable, StrictCodingKey {
        case date, score
    }
}

/// One finished Monday-to-Sunday week. The newest has no `nextWeekStart` and holds the `suggestion`.
public struct WeeklyReview: Codable, Equatable, Sendable {
    public let weekStart: String
    public let weekEnd: String
    public let previousWeekStart: String?
    public let nextWeekStart: String?
    public let quiet: Bool
    public let findings: [ReviewFinding]
    public let suggestion: ReviewSuggestion?
    public let training: ReviewTraining
    public let fitness: ReviewFitness?
    public let readiness: ReviewReadiness?
    public let weight: ReviewWeight?
    public let meals: ReviewMeals
    public let groceries: ReviewGroceries?
    public let loadWeeks: [ReviewLoadWeek]
    public let readinessDays: [ReviewReadinessDay]

    enum CodingKeys: String, CodingKey, CaseIterable, StrictCodingKey {
        case weekStart, weekEnd, previousWeekStart, nextWeekStart, quiet, findings, suggestion, training
        case fitness, readiness, weight, meals, groceries, loadWeeks, readinessDays
    }
}
