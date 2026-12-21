import Foundation

public struct GeneratePlanBody: Codable, Equatable, Sendable {
    public let goalId: String

    public init(goalId: String) {
        self.goalId = goalId
    }

    enum CodingKeys: String, CodingKey, CaseIterable, StrictCodingKey {
        case goalId
    }
}

public struct UpdatePlannedWorkoutBody: Codable, Equatable, Sendable {
    public let status: PlannedWorkoutStatus?
    public let date: String?
    public let completedWorkoutId: String?

    public init(
        status: PlannedWorkoutStatus? = nil,
        date: String? = nil,
        completedWorkoutId: String? = nil
    ) {
        self.status = status
        self.date = date
        self.completedWorkoutId = completedWorkoutId
    }

    enum CodingKeys: String, CodingKey, CaseIterable, StrictCodingKey {
        case status, date, completedWorkoutId
    }
}

public struct GenerateMealPlanBody: Codable, Equatable, Sendable {
    public let weekStart: String

    public init(weekStart: String) {
        self.weekStart = weekStart
    }

    enum CodingKeys: String, CodingKey, CaseIterable, StrictCodingKey {
        case weekStart
    }
}

public struct UpdateMealPlanBody: Codable, Equatable, Sendable {
    public let date: String
    public let slot: MealSlot
    public let recipeId: String?
    public let servings: Double?

    public init(date: String, slot: MealSlot, recipeId: String? = nil, servings: Double? = nil) {
        self.date = date
        self.slot = slot
        self.recipeId = recipeId
        self.servings = servings
    }

    enum CodingKeys: String, CodingKey, CaseIterable, StrictCodingKey {
        case date, slot, recipeId, servings
    }
}

public struct NutritionTargetsResponse: Codable, Equatable, Sendable {
    public let from: String
    public let to: String
    public let targets: [NutritionTargets]

    enum CodingKeys: String, CodingKey, CaseIterable, StrictCodingKey {
        case from, to, targets
    }
}
