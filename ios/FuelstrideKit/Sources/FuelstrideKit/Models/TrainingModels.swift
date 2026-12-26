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

extension TrainingPlan {
    /// The plan with the session of the same id replaced.
    public func replacing(_ workout: PlannedWorkout) -> TrainingPlan {
        TrainingPlan(
            id: id,
            userId: userId,
            goalId: goalId,
            status: status,
            startDate: startDate,
            weeks: weeks.map { week in
                PlanWeek(
                    index: week.index,
                    focus: week.focus,
                    plannedLoad: week.plannedLoad,
                    days: week.days.map { $0.id == workout.id ? workout : $0 }
                )
            },
            rationale: rationale,
            generatedBy: generatedBy
        )
    }
}

/// The days a planned session may move to; `message` says why there is none.
public struct PlannedWorkoutMoveOptionsResponse: Codable, Equatable, Sendable {
    public let workoutId: String
    public let date: String
    public let dates: [String]
    public let message: String?

    enum CodingKeys: String, CodingKey, CaseIterable, StrictCodingKey {
        case workoutId, date, dates, message
    }

    public init(workoutId: String, date: String, dates: [String], message: String? = nil) {
        self.workoutId = workoutId
        self.date = date
        self.dates = dates
        self.message = message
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
