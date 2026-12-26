import Foundation
@testable import FuelstrideKit
@testable import Fuelstride

struct TodayUpdateCall: Equatable {
    let planId: String
    let workoutId: String
    let body: UpdatePlannedWorkoutBody
}

final class FakeReviewMarks: ReviewMarks, @unchecked Sendable {
    private var week: String?

    func openedWeek() -> String? { week }

    func markOpened(_ weekStart: String) {
        week = weekStart
    }
}

final class FakeRefuelMarks: RefuelMarks, @unchecked Sendable {
    private var date: Date?

    func eatenAt() -> Date? { date }

    func markEaten(at date: Date) {
        self.date = date
    }
}

final class FakeTodayService: TodayServicing, @unchecked Sendable {
    var dailyStream: AsyncStream<Loadable<DailyResponse>> = TestFixtures.stream([.empty])
    /// The days before today, read for the HRV baseline.
    var historyStream: AsyncStream<Loadable<DailyResponse>> = TestFixtures.stream([.empty])
    var planStream: AsyncStream<Loadable<TrainingPlan>> = TestFixtures.stream([.empty])
    var workoutsStream: AsyncStream<Loadable<WorkoutListResponse>> = TestFixtures.stream([.empty])
    var proposalsStream: AsyncStream<Loadable<ProposalListResponse>> = TestFixtures.stream([.empty])
    var targetsStream: AsyncStream<Loadable<NutritionTargetsResponse>> = TestFixtures.stream([.empty])
    var mealPlanStream: AsyncStream<Loadable<MealPlan>> = TestFixtures.stream([.empty])
    var profileStream: AsyncStream<Loadable<MeResponse>> = TestFixtures.stream([.empty])
    var connectionsStream: AsyncStream<Loadable<ConnectionListResponse>> = TestFixtures.stream([.empty])
    var recipeStreams: [String: [Loadable<Recipe>]] = [:]
    var updateResult: APIResult<PlannedWorkout> = .offline
    private(set) var updateCalls: [TodayUpdateCall] = []

    func daily(from: String, to: String) -> AsyncStream<Loadable<DailyResponse>> {
        from == to ? dailyStream : historyStream
    }

    func activePlan() -> AsyncStream<Loadable<TrainingPlan>> {
        planStream
    }

    func workouts(query: WorkoutListQuery) -> AsyncStream<Loadable<WorkoutListResponse>> {
        workoutsStream
    }

    func pendingProposals() -> AsyncStream<Loadable<ProposalListResponse>> {
        proposalsStream
    }

    func nutritionTargets(from: String, to: String) -> AsyncStream<Loadable<NutritionTargetsResponse>> {
        targetsStream
    }

    var nextMealPlanStream: AsyncStream<Loadable<MealPlan>> = TestFixtures.stream([.empty])

    func nextMealPlan() -> AsyncStream<Loadable<MealPlan>> {
        nextMealPlanStream
    }

    var refuelStream: AsyncStream<Loadable<RefuelGuidance>> = TestFixtures.stream([.empty])

    var reviewStream: AsyncStream<Loadable<WeeklyReview>> = TestFixtures.stream([.empty])

    func weeklyReview(weekStart: String?) -> AsyncStream<Loadable<WeeklyReview>> {
        reviewStream
    }

    func refuel() -> AsyncStream<Loadable<RefuelGuidance>> {
        refuelStream
    }

    func currentMealPlan() -> AsyncStream<Loadable<MealPlan>> {
        mealPlanStream
    }

    func recipe(id: String) -> AsyncStream<Loadable<Recipe>> {
        TestFixtures.stream(recipeStreams[id] ?? [.empty])
    }

    func profile() -> AsyncStream<Loadable<MeResponse>> {
        profileStream
    }

    func connections() -> AsyncStream<Loadable<ConnectionListResponse>> {
        connectionsStream
    }

    func updatePlannedWorkout(
        planId: String,
        workoutId: String,
        body: UpdatePlannedWorkoutBody
    ) async -> APIResult<PlannedWorkout> {
        updateCalls.append(TodayUpdateCall(planId: planId, workoutId: workoutId, body: body))
        return updateResult
    }
}

final class FakeTrainService: TrainServicing, @unchecked Sendable {
    var planStream: AsyncStream<Loadable<TrainingPlan>> = TestFixtures.stream([.empty])
    var workoutsStream: AsyncStream<Loadable<WorkoutListResponse>> = TestFixtures.stream([.empty])
    var insightsStream: AsyncStream<Loadable<TrainingInsightsResponse>> = TestFixtures.stream([.empty])
    var goalStream: AsyncStream<Loadable<GoalCurrentResponse>> = TestFixtures.stream([.empty])
    var proposalsStream: AsyncStream<Loadable<ProposalListResponse>> = TestFixtures.stream([.empty])
    var dailyStream: AsyncStream<Loadable<DailyResponse>> = TestFixtures.stream([.empty])
    var fitnessStream: AsyncStream<Loadable<FitnessTrendResponse>> = TestFixtures.stream([.empty])
    var workoutStreams: [String: [Loadable<Workout>]] = [:]
    var updateResult: APIResult<PlannedWorkout> = .offline
    var generateResult: APIResult<JobAcceptedResponse> = .offline
    var jobResponses: [APIResult<Job>] = []
    var acceptResult: APIResult<Proposal> = .offline
    var rejectResult: APIResult<Proposal> = .offline
    var onJob: (@Sendable () async -> Void)?
    private(set) var generatedGoalIds: [String] = []
    private(set) var jobIds: [String] = []
    private(set) var acceptedIds: [String] = []
    private(set) var rejectedIds: [String] = []
    private(set) var proposalQueries: [ProposalListQuery] = []
    private(set) var updateCalls: [TodayUpdateCall] = []

    func activePlan() -> AsyncStream<Loadable<TrainingPlan>> {
        planStream
    }

    func workouts(query: WorkoutListQuery) -> AsyncStream<Loadable<WorkoutListResponse>> {
        workoutsStream
    }

    func insights() -> AsyncStream<Loadable<TrainingInsightsResponse>> {
        insightsStream
    }

    func fitnessTrend(from: String, to: String) -> AsyncStream<Loadable<FitnessTrendResponse>> {
        fitnessStream
    }

    func currentGoal() -> AsyncStream<Loadable<GoalCurrentResponse>> {
        goalStream
    }

    func proposals(query: ProposalListQuery) -> AsyncStream<Loadable<ProposalListResponse>> {
        proposalQueries.append(query)
        return proposalsStream
    }

    func daily(from: String, to: String) -> AsyncStream<Loadable<DailyResponse>> {
        dailyStream
    }

    func workout(id: String) -> AsyncStream<Loadable<Workout>> {
        TestFixtures.stream(workoutStreams[id] ?? [.empty])
    }

    func updatePlannedWorkout(
        planId: String,
        workoutId: String,
        body: UpdatePlannedWorkoutBody
    ) async -> APIResult<PlannedWorkout> {
        updateCalls.append(TodayUpdateCall(planId: planId, workoutId: workoutId, body: body))
        return updateResult
    }

    var optionsResult: APIResult<PlannedWorkoutMoveOptionsResponse> = .offline
    var moveResult: @Sendable (String) -> APIResult<PlannedWorkout> = { _ in .offline }
    private(set) var moveCalls: [String] = []

    func moveOptions(planId: String, workoutId: String) async -> APIResult<PlannedWorkoutMoveOptionsResponse> {
        optionsResult
    }

    func movePlannedWorkout(planId: String, workoutId: String, date: String) async -> APIResult<PlannedWorkout> {
        moveCalls.append(date)
        return moveResult(date)
    }

    var stopResult: APIResult<OkResponse> = .success(OkResponse(ok: true))
    private(set) var stopCalls: [String] = []

    func stopPlan(id: String) async -> APIResult<OkResponse> {
        stopCalls.append(id)
        if case .success = stopResult {
            planStream = TestFixtures.stream([.error(.api(APIError(code: .notFound, message: "No plan.")))])
        }
        return stopResult
    }

    func generateTrainingPlan(goalId: String) async -> APIResult<JobAcceptedResponse> {
        generatedGoalIds.append(goalId)
        return generateResult
    }

    func job(id: String) async -> APIResult<Job> {
        jobIds.append(id)
        await onJob?()
        guard !jobResponses.isEmpty else {
            return .failure(APIError(code: .internalError, message: "No job response queued"))
        }
        return jobResponses.removeFirst()
    }

    func acceptProposal(id: String) async -> APIResult<Proposal> {
        acceptedIds.append(id)
        return acceptResult
    }

    func rejectProposal(id: String) async -> APIResult<Proposal> {
        rejectedIds.append(id)
        return rejectResult
    }
}
