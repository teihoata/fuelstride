import Foundation

public struct WorkoutStep: Codable, Equatable, Sendable {
    public let description: String
    public let durationMin: Double?
    public let distanceM: Double?
    public let target: String?
    public let repeats: Int?

    enum CodingKeys: String, CodingKey, CaseIterable, StrictCodingKey {
        case description, durationMin, distanceM, target, repeats
    }
}

public struct PlannedWorkout: Codable, Equatable, Sendable {
    public let id: String
    public let date: String
    public let sport: Sport
    public let title: String
    public let purpose: String
    public let durationMin: Double
    public let intensity: WorkoutIntensity
    public let steps: [WorkoutStep]
    public let status: PlannedWorkoutStatus
    public let completedWorkoutId: String?

    enum CodingKeys: String, CodingKey, CaseIterable, StrictCodingKey {
        case id, date, sport, title, purpose, durationMin, intensity, steps, status, completedWorkoutId
    }
}

public struct PlanWeek: Codable, Equatable, Sendable {
    public let index: Int
    public let focus: String
    public let plannedLoad: Double
    public let days: [PlannedWorkout]

    enum CodingKeys: String, CodingKey, CaseIterable, StrictCodingKey {
        case index, focus, plannedLoad, days
    }
}

public struct PlanGenerator: Codable, Equatable, Sendable {
    public let model: String
    public let at: String

    enum CodingKeys: String, CodingKey, CaseIterable, StrictCodingKey {
        case model, at
    }
}

public struct TrainingPlan: Codable, Equatable, Sendable {
    public let id: String
    public let userId: String
    public let goalId: String
    public let status: TrainingPlanStatus
    public let startDate: String
    public let weeks: [PlanWeek]
    public let rationale: String
    public let generatedBy: PlanGenerator

    enum CodingKeys: String, CodingKey, CaseIterable, StrictCodingKey {
        case id, userId, goalId, status, startDate, weeks, rationale, generatedBy
    }
}
