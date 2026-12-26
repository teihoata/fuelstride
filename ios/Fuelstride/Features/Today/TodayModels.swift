import Foundation
import FuelstrideDesign
import FuelstrideKit

/// The data Today reads from the repositories. Tests and previews supply their own implementation.
protocol TodayServicing: Sendable {
    func daily(from: String, to: String) -> AsyncStream<Loadable<DailyResponse>>
    func activePlan() -> AsyncStream<Loadable<TrainingPlan>>
    func workouts(query: WorkoutListQuery) -> AsyncStream<Loadable<WorkoutListResponse>>
    func pendingProposals() -> AsyncStream<Loadable<ProposalListResponse>>
    func nutritionTargets(from: String, to: String) -> AsyncStream<Loadable<NutritionTargetsResponse>>
    func currentMealPlan() -> AsyncStream<Loadable<MealPlan>>
    func nextMealPlan() -> AsyncStream<Loadable<MealPlan>>
    func refuel() -> AsyncStream<Loadable<RefuelGuidance>>
    func weeklyReview(weekStart: String?) -> AsyncStream<Loadable<WeeklyReview>>
    func recipe(id: String) -> AsyncStream<Loadable<Recipe>>
    func profile() -> AsyncStream<Loadable<MeResponse>>
    func connections() -> AsyncStream<Loadable<ConnectionListResponse>>
    func updatePlannedWorkout(
        planId: String,
        workoutId: String,
        body: UpdatePlannedWorkoutBody
    ) async -> APIResult<PlannedWorkout>
}

/// One state shape for the Today screen.
enum TodayScreenState: Equatable {
    case loading
    case content(TodayContent, isStale: Bool)
    case empty
    case error(LoadError)
}

struct TodayContent: Equatable {
    let dateText: String
    let eyebrowDate: String
    let initials: String?
    let statement: String
    let heroEnergy: Energy
    let readiness: TodayReadiness
    /// Last night's sleep and this morning's HRV beside the gauge; only those with a reading.
    let heroStats: [TodayHeroStat]
    let workout: TodayWorkout?
    let fuel: TodayFuel?
    let pendingProposalCount: Int
    let pendingProposalMessage: String?
    let proposalTab: AppTab
    let shop: TodayShop?
    let syncText: String
    /// What to eat after today's workout, until its window passes or the person has eaten.
    var refuel: RefuelCard?
    /// Today's training is done, planned or not.
    var isDone = false
    /// Last week in review, until it is opened.
    var review: ReviewCard?
}

enum TodayReadiness: Equatable {
    case insufficientData(missing: [String])
    case scored(score: Int, drivers: [TodayReadinessDriver])

    var missingMessage: String {
        guard case .insufficientData(let missing) = self else { return "" }
        if missing.isEmpty {
            return "Not enough history yet. Keep syncing for a week to see your readiness."
        }
        return "Still missing: \(missing.joined(separator: ", "))."
    }
}

struct TodayReadinessDriver: Equatable, Identifiable {
    let key: ReadinessDriverKey
    let title: String
    let detail: String
    let contribution: Int

    var id: String { key.rawValue }

    var contributionText: String {
        contribution > 0 ? "+\(contribution)" : "\(contribution)"
    }
}

struct TodayWorkout: Equatable {
    let plannedWorkoutId: String?
    let title: String
    let subtitle: String
    let durationMinutes: Int?
    let kindText: String?
    let isDone: Bool
    let statusLabel: String
    let sourceAttribution: String?
    let canMarkDone: Bool
    let canSkip: Bool
    let isUpdating: Bool
}

struct TodayFuel: Equatable {
    let targets: TodayFuelTargets?
    let meals: [TodayMeal]
    let mealsMessage: String?
    let nextMealText: String?
}

struct TodayFuelTargets: Equatable {
    let dayTypeLabel: String
    let energyText: String
    let energyValue: String
    let energyUnit: String
    let fibreText: String
    let fluidText: String
    let proteinG: Double
    let carbsG: Double
    let fatG: Double
}

struct TodayMeal: Equatable, Identifiable {
    let id: String
    let slotLabel: String
    let title: String
    let detailText: String
}

/// What is left on the newest grocery list.
struct TodayShop: Equatable {
    let itemsLeft: Int
    let totalCents: Int?
}

/// One reading beside the readiness gauge.
struct TodayHeroStat: Equatable, Identifiable {
    let title: String
    let value: String
    let spoken: String

    var id: String { title }
}
