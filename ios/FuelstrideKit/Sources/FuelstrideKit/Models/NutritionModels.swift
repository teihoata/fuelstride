import Foundation

public struct NutritionTargets: Codable, Equatable, Sendable {
    public let date: String
    public let dayType: DayType
    public let energyKJ: Double
    public let proteinG: Double
    public let carbsG: Double
    public let fatG: Double
    public let fibreG: Double
    public let fluidMl: Double

    enum CodingKeys: String, CodingKey, CaseIterable, StrictCodingKey {
        case date, dayType, energyKJ, proteinG, carbsG, fatG, fibreG, fluidMl
    }
}

/// One of today's planned meals as one person eats it: every amount counts `servings`.
public struct RefuelMeal: Codable, Equatable, Sendable {
    public let slot: MealSlot
    public let recipeId: String
    public let title: String
    public let servings: Double
    public let carbsG: Double
    public let proteinG: Double

    enum CodingKeys: String, CodingKey, CaseIterable, StrictCodingKey {
        case slot, recipeId, title, servings, carbsG, proteinG
    }
}

public struct RefuelAmounts: Codable, Equatable, Sendable {
    public let carbsG: Double
    public let proteinG: Double
    public let fluidMl: Double

    enum CodingKeys: String, CodingKey, CaseIterable, StrictCodingKey {
        case carbsG, proteinG, fluidMl
    }
}

/// What to eat and drink after the workout just finished. No `amounts` means the next meal covers it.
public struct RefuelGuidance: Codable, Equatable, Sendable {
    public let workoutId: String
    public let sport: Sport
    public let durationMin: Double
    public let effort: RefuelEffort
    public let finishedAt: String
    public let eatBy: String
    public let amounts: RefuelAmounts?
    public let weightKnown: Bool
    public let anotherSessionToday: Bool
    public let nextMeal: RefuelMeal?
    public let nextMealCovers: Bool

    enum CodingKeys: String, CodingKey, CaseIterable, StrictCodingKey {
        case workoutId, sport, durationMin, effort, finishedAt, eatBy, amounts, weightKnown
        case anotherSessionToday, nextMeal, nextMealCovers
    }
}

public struct Nutrition: Codable, Equatable, Sendable {
    public let energyKJ: Double
    public let proteinG: Double
    public let carbsG: Double
    public let fatG: Double
    public let fibreG: Double

    enum CodingKeys: String, CodingKey, CaseIterable, StrictCodingKey {
        case energyKJ, proteinG, carbsG, fatG, fibreG
    }
}

public struct Ingredient: Codable, Equatable, Sendable {
    public let name: String
    public let quantity: Double
    public let unit: QuantityUnit
    public let grams: Double
    public let category: Aisle
    public let foodId: String?

    enum CodingKeys: String, CodingKey, CaseIterable, StrictCodingKey {
        case name, quantity, unit, grams, category, foodId
    }
}

public struct Recipe: Codable, Equatable, Sendable {
    public let id: String
    public let title: String
    public let servings: Int
    public let timeMin: Double
    public let ingredients: [Ingredient]
    public let steps: [String]
    public let perServing: Nutrition
    public let tags: [String]
    public let origin: RecipeOrigin

    enum CodingKeys: String, CodingKey, CaseIterable, StrictCodingKey {
        case id, title, servings, timeMin, ingredients, steps, perServing, tags, origin
    }
}

public struct MealEntry: Codable, Equatable, Sendable {
    public let slot: MealSlot
    public let recipeId: String
    public let servings: Double

    public init(slot: MealSlot, recipeId: String, servings: Double) {
        self.slot = slot
        self.recipeId = recipeId
        self.servings = servings
    }

    enum CodingKeys: String, CodingKey, CaseIterable, StrictCodingKey {
        case slot, recipeId, servings
    }
}

public struct MealPlanDay: Codable, Equatable, Sendable {
    public let date: String
    public let meals: [MealEntry]

    enum CodingKeys: String, CodingKey, CaseIterable, StrictCodingKey {
        case date, meals
    }
}

public struct MealPlan: Codable, Equatable, Sendable {
    public let id: String
    public let userId: String
    public let weekStart: String
    public let status: MealPlanStatus
    public let days: [MealPlanDay]

    enum CodingKeys: String, CodingKey, CaseIterable, StrictCodingKey {
        case id, userId, weekStart, status, days
    }
}
