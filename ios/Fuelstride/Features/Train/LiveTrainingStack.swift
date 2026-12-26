import Foundation
import FuelstrideKit

/// The live service shared by the Today and Train screens.
struct LiveTrainingService: TodayServicing, TrainServicing, Sendable {
    let api: APIClient
    let training: TrainingRepository
    let nutrition: NutritionRepository
    let account: AccountRepository
    let coach: CoachRepository
    let connectionsRepository: ConnectionsRepository

    func daily(from: String, to: String) -> AsyncStream<Loadable<DailyResponse>> {
        training.daily(from: from, to: to)
    }

    func activePlan() -> AsyncStream<Loadable<TrainingPlan>> {
        training.activePlan()
    }

    func workouts(query: WorkoutListQuery) -> AsyncStream<Loadable<WorkoutListResponse>> {
        training.workouts(query: query)
    }

    func insights() -> AsyncStream<Loadable<TrainingInsightsResponse>> {
        training.insights()
    }

    func fitnessTrend(from: String, to: String) -> AsyncStream<Loadable<FitnessTrendResponse>> {
        training.fitnessTrend(from: from, to: to)
    }

    func currentGoal() -> AsyncStream<Loadable<GoalCurrentResponse>> {
        training.currentGoal()
    }

    func proposals(query: ProposalListQuery) -> AsyncStream<Loadable<ProposalListResponse>> {
        coach.proposals(query: query)
    }

    func pendingProposals() -> AsyncStream<Loadable<ProposalListResponse>> {
        coach.proposals(query: ProposalListQuery(status: .pending))
    }

    func nutritionTargets(from: String, to: String) -> AsyncStream<Loadable<NutritionTargetsResponse>> {
        nutrition.targets(from: from, to: to)
    }

    func currentMealPlan() -> AsyncStream<Loadable<MealPlan>> {
        nutrition.currentMealPlan()
    }

    func nextMealPlan() -> AsyncStream<Loadable<MealPlan>> {
        nutrition.nextMealPlan()
    }

    func refuel() -> AsyncStream<Loadable<RefuelGuidance>> {
        nutrition.refuel()
    }

    func weeklyReview(weekStart: String?) -> AsyncStream<Loadable<WeeklyReview>> {
        training.weeklyReview(weekStart: weekStart)
    }

    func recipe(id: String) -> AsyncStream<Loadable<Recipe>> {
        nutrition.recipe(id: id)
    }

    func profile() -> AsyncStream<Loadable<MeResponse>> {
        account.me()
    }

    func connections() -> AsyncStream<Loadable<ConnectionListResponse>> {
        connectionsRepository.connections()
    }

    func workout(id: String) -> AsyncStream<Loadable<Workout>> {
        training.workout(id: id)
    }

    func updatePlannedWorkout(
        planId: String,
        workoutId: String,
        body: UpdatePlannedWorkoutBody
    ) async -> APIResult<PlannedWorkout> {
        await training.updatePlannedWorkout(planId: planId, workoutId: workoutId, body: body)
    }

    func moveOptions(planId: String, workoutId: String) async -> APIResult<PlannedWorkoutMoveOptionsResponse> {
        await training.moveOptions(planId: planId, workoutId: workoutId)
    }

    func movePlannedWorkout(planId: String, workoutId: String, date: String) async -> APIResult<PlannedWorkout> {
        await training.movePlannedWorkout(planId: planId, workoutId: workoutId, date: date)
    }

    func generateTrainingPlan(goalId: String) async -> APIResult<JobAcceptedResponse> {
        await training.generateTrainingPlan(goalId: goalId)
    }

    func stopPlan(id: String) async -> APIResult<OkResponse> {
        await training.stopPlan(id: id)
    }

    func job(id: String) async -> APIResult<Job> {
        await api.getJob(id: id)
    }

    func acceptProposal(id: String) async -> APIResult<Proposal> {
        await coach.acceptProposal(id: id)
    }

    func rejectProposal(id: String) async -> APIResult<Proposal> {
        await coach.rejectProposal(id: id)
    }
}

/// Builds the app's API client, SwiftData stores and repositories once for Today and Train.
@MainActor
final class LiveTrainingStack {
    static let shared = LiveTrainingStack()

    let service: LiveTrainingService
    private let stores: AppDataStores?

    private init() {
        let baseURL = APIConfiguration.baseURL(in: .main)
        let api = AppServices.apiClient(baseURL: baseURL)
        let dataStores = AppDataStores.live()
        let cache: any CacheStore = dataStores?.cache ?? InMemoryCacheStore()
        let outbox: any OutboxStore = dataStores?.outbox ?? InMemoryOutboxStore()
        stores = dataStores
        service = LiveTrainingService(
            api: api,
            training: TrainingRepository(api: api, cache: cache, outbox: outbox),
            nutrition: NutritionRepository(api: api, cache: cache),
            account: AccountRepository(api: api, cache: cache),
            coach: CoachRepository(api: api, cache: cache),
            connectionsRepository: ConnectionsRepository(api: api, cache: cache)
        )
    }
}
