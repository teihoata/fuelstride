import Foundation
import FuelstrideKit

/// The data the Train screens read from the repositories. Tests and previews supply their own.
protocol TrainServicing: Sendable {
    func activePlan() -> AsyncStream<Loadable<TrainingPlan>>
    func workouts(query: WorkoutListQuery) -> AsyncStream<Loadable<WorkoutListResponse>>
    func insights() -> AsyncStream<Loadable<TrainingInsightsResponse>>
    func fitnessTrend(from: String, to: String) -> AsyncStream<Loadable<FitnessTrendResponse>>
    func currentGoal() -> AsyncStream<Loadable<GoalCurrentResponse>>
    func proposals(query: ProposalListQuery) -> AsyncStream<Loadable<ProposalListResponse>>
    func daily(from: String, to: String) -> AsyncStream<Loadable<DailyResponse>>
    func workout(id: String) -> AsyncStream<Loadable<Workout>>
    func updatePlannedWorkout(
        planId: String,
        workoutId: String,
        body: UpdatePlannedWorkoutBody
    ) async -> APIResult<PlannedWorkout>
    func moveOptions(planId: String, workoutId: String) async -> APIResult<PlannedWorkoutMoveOptionsResponse>
    func movePlannedWorkout(planId: String, workoutId: String, date: String) async -> APIResult<PlannedWorkout>
    func generateTrainingPlan(goalId: String) async -> APIResult<JobAcceptedResponse>
    func stopPlan(id: String) async -> APIResult<OkResponse>
    func job(id: String) async -> APIResult<Job>
    func acceptProposal(id: String) async -> APIResult<Proposal>
    func rejectProposal(id: String) async -> APIResult<Proposal>
}

/// One state shape for the Train root screen.
enum TrainScreenState: Equatable {
    case loading
    case content(TrainContent, isStale: Bool)
    case empty
    case error(LoadError)
}

struct TrainContent: Equatable {
    let today: String
    let selectedDate: String
    let selectedDateText: String
    let weekDays: [WeekDay]
    let selectedPlanned: [TrainPlannedRow]
    let selectedDayMessage: String?
    let planWeeks: [TrainPlanWeek]
    let hasPlan: Bool
    let history: [TrainWorkoutRow]
    let historyMessage: String?
    let trends: TrainTrends
    let pendingProposal: Proposal?
    let pendingProposalCount: Int
    let generateButtonTitle: String
    var heroEyebrow = "This week"
    var heroStatement = "Your week."
    var skyline: [SkylineDay] = []
    var proposalFootnote: String?
    var planId: String?
}

struct TrainPlannedRow: Equatable, Identifiable {
    let id: String
    let date: String
    let dateText: String
    let title: String
    let detail: String
    let statusLabel: String
    var status: PlannedWorkoutStatus = .planned
    var purpose = ""
    var durationMinutes: Double = 0
    var intensity: WorkoutIntensity?
}

struct TrainPlanWeek: Equatable, Identifiable {
    let id: Int
    let title: String
    let loadText: String
    let days: [TrainPlannedRow]
}

struct TrainWorkoutRow: Equatable, Identifiable {
    let id: String
    let title: String
    let detail: String
    let sourceAttribution: String
    var sport: Sport = .other
    /// Distance, or duration when there is no distance.
    var headline = ""
}

struct TrainTrends: Equatable {
    let loadPoints: [TrendPoint]
    let fitnessPoints: [TrendPoint]
    let fatiguePoints: [TrendPoint]
    let volumePoints: [TrendPoint]
    let averageWeeklyLoadText: String?
    let volumeUnit: String
    /// The server's form figure for today; nil without training.
    var formText: String?
    /// Why there is no fitness or fatigue chart.
    var fitnessMessage = "No training yet."
    /// The last year of daily summaries, for weight, sleep and HRV.
    var days: [DailySummary] = []
    var today = ""
    /// The daily summaries could not be loaded and none were saved.
    var daysUnavailable = false

    static let empty = TrainTrends(
        loadPoints: [],
        fitnessPoints: [],
        fatiguePoints: [],
        volumePoints: [],
        averageWeeklyLoadText: nil,
        volumeUnit: "km"
    )
}

/// One state shape for a completed workout's detail screen.
enum WorkoutDetailState: Equatable {
    case loading
    case content(WorkoutDetailContent)
    case empty
    case error(LoadError)
}

struct WorkoutDetailContent: Equatable {
    let id: String
    let title: String
    let subtitle: String
    let sourceAttribution: String
    let durationText: String
    let distanceText: String?
    let averageHeartRateText: String?
    let maxHeartRateText: String?
    let averagePowerText: String?
    let normalisedPowerText: String?
    let cadenceText: String?
    let energyText: String?
    let elevationText: String?
    let loadText: String?
    let zoneSeconds: [Double]?
    let notes: String?
    var distanceM: Double?
    var durationS: Double = 0
}

/// One state shape for a planned workout's detail screen.
enum PlannedWorkoutDetailState: Equatable {
    case loading
    case content(PlannedWorkoutDetailContent)
    case empty
    case error(LoadError)
}

struct PlannedWorkoutDetailContent: Equatable {
    let id: String
    let title: String
    let dateText: String
    let summaryText: String
    let purpose: String
    let intensityLabel: String
    let statusLabel: String
    let steps: [PlannedStepRow]
    var distanceM: Double?
    var durationMinutes: Double = 0
    var intensity: WorkoutIntensity?
}

struct PlannedStepRow: Equatable, Identifiable {
    let id: Int
    let title: String
    let detail: String
}

/// One state shape for the plan generation flow.
enum PlanGenerationState: Equatable {
    case loading
    case goal(TrainGoalSummary)
    case generating(String)
    case review(PlanProposalReview)
    case accepted(String)
    case rejected(String)
    case empty
    case error(LoadError)
}

struct TrainGoalSummary: Equatable {
    let id: String
    let title: String
    let kindLabel: String
    let sportLabel: String?
    let targetDateText: String?
    let availabilityText: String
    let constraints: [String]
}

struct PlanProposalReview: Equatable {
    let proposalId: String
    let summary: String
    let rationale: String
    let weeks: [TrainPlanWeek]
    var changes: [PlanWeekChange] = []
}
