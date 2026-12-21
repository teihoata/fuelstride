import Foundation

public struct User: Codable, Equatable, Sendable {
    public let id: String
    public let email: String
    public let createdAt: String

    enum CodingKeys: String, CodingKey, CaseIterable, StrictCodingKey {
        case id, email, createdAt
    }
}

public struct DietaryPrefs: Codable, Equatable, Sendable {
    public let pattern: DietaryPattern
    public let allergens: [Allergen]
    public let dislikes: [String]
    public let cookingSkill: CookingSkill
    public let maxWeeknightMinutes: Int

    public init(
        pattern: DietaryPattern,
        allergens: [Allergen],
        dislikes: [String],
        cookingSkill: CookingSkill,
        maxWeeknightMinutes: Int
    ) {
        self.pattern = pattern
        self.allergens = allergens
        self.dislikes = dislikes
        self.cookingSkill = cookingSkill
        self.maxWeeknightMinutes = maxWeeknightMinutes
    }

    enum CodingKeys: String, CodingKey, CaseIterable, StrictCodingKey {
        case pattern, allergens, dislikes, cookingSkill, maxWeeknightMinutes
    }
}

public struct Profile: Codable, Equatable, Sendable {
    public let userId: String
    public let displayName: String?
    public let birthYear: Int?
    public let sex: Sex?
    public let heightCm: Double?
    public let weightKg: Double?
    public let timeZone: String
    public let locale: String
    public let energyUnit: EnergyUnit
    public let dietary: DietaryPrefs
    public let householdSize: Int
    public let weeklyGroceryBudgetCents: Int?

    enum CodingKeys: String, CodingKey, CaseIterable, StrictCodingKey {
        case userId, displayName, birthYear, sex, heightCm, weightKg
        case timeZone, locale, energyUnit, dietary, householdSize, weeklyGroceryBudgetCents
    }
}

public struct GoalAvailability: Codable, Equatable, Sendable {
    public let daysPerWeek: Int
    public let minutesPerDay: [Int]

    public init(daysPerWeek: Int, minutesPerDay: [Int]) {
        self.daysPerWeek = daysPerWeek
        self.minutesPerDay = minutesPerDay
    }

    enum CodingKeys: String, CodingKey, CaseIterable, StrictCodingKey {
        case daysPerWeek, minutesPerDay
    }
}

public struct Goal: Codable, Equatable, Sendable {
    public let id: String
    public let userId: String
    public let kind: GoalKind
    public let title: String
    public let sport: Sport?
    public let targetDate: String?
    public let targetValue: Double?
    public let availability: GoalAvailability
    public let constraints: [String]
    public let status: GoalStatus

    enum CodingKeys: String, CodingKey, CaseIterable, StrictCodingKey {
        case id, userId, kind, title, sport, targetDate, targetValue
        case availability, constraints, status
    }
}

public struct Consent: Codable, Equatable, Sendable {
    public let userId: String
    public let aiProcessing: Bool
    public let aiSources: [SourceId]
    public let grantedAt: String

    enum CodingKeys: String, CodingKey, CaseIterable, StrictCodingKey {
        case userId, aiProcessing, aiSources, grantedAt
    }
}
