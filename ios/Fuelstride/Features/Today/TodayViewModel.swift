import Foundation
import FuelstrideKit
import Observation

/// Drives the Today screen: cache-first streams from every area, the combined screen state,
/// and marking today's planned workout done or skipped.
@MainActor
@Observable
final class TodayViewModel {
    var state: TodayScreenState
    private(set) var actionError: String?
    private(set) var actionNotice: String?
    private(set) var updatingWorkoutId: String?

    let service: (any TodayServicing)?
    let shop: (any ShopService)?
    var shopList: ShopListData?
    var shopTotalCents: Int?
    /// HRV readings before today, which the hero compares today's with.
    var earlierHrv: [Double] = []
    let refuelMarks: any RefuelMarks
    let reviewMarks: any ReviewMarks
    let now: () -> Date
    var hasLoaded = false
    var activeStreams = 0
    /// A health sync finished during the first read, so the training is read again after it.
    var isRefreshDue = false
    var dailyState: Loadable<DailyResponse>?
    var planState: Loadable<TrainingPlan>?
    var workoutsState: Loadable<WorkoutListResponse>?
    var proposalsState: Loadable<ProposalListResponse>?
    var targetsState: Loadable<NutritionTargetsResponse>?
    var mealPlanState: Loadable<MealPlan>?
    /// Next week's plan, which holds today's meals if this phone last heard from the server
    /// before Monday.
    var nextMealPlan: MealPlan?
    /// What to eat after the workout just finished; usually there is nothing.
    var refuelGuidance: RefuelGuidance?
    /// The newest finished week; its card leaves once it is opened.
    var weeklyReview: WeeklyReview?
    var profileState: Loadable<MeResponse>?
    var connectionsState: Loadable<ConnectionListResponse>?
    var recipes: [String: Recipe] = [:]
    var statusOverrides: [String: PlannedWorkoutStatus] = [:]
    var refreshes = RefreshTracker()

    /// Why some of what is on screen is saved data that could not be refreshed.
    var refreshFailure: LoadError? {
        refreshes.failure
    }

    init(
        service: any TodayServicing,
        shop: (any ShopService)? = nil,
        refuelMarks: any RefuelMarks = DefaultsRefuelMarks(),
        reviewMarks: any ReviewMarks = DefaultsReviewMarks(),
        now: @escaping () -> Date = { Date() }
    ) {
        self.service = service
        self.shop = shop
        self.refuelMarks = refuelMarks
        self.reviewMarks = reviewMarks
        self.now = now
        self.state = .loading
    }

    /// Stale preview content stands for a phone that is offline.
    init(previewState: TodayScreenState) {
        if case .content(_, true) = previewState {
            refreshes = RefreshTracker(failure: .offline)
        }
        self.service = nil
        self.shop = nil
        self.refuelMarks = DefaultsRefuelMarks()
        self.reviewMarks = DefaultsReviewMarks()
        self.now = { Date(timeIntervalSince1970: 1_797_719_600) }
        self.state = previewState
        self.hasLoaded = true
    }

    func loadIfNeeded() async {
        guard !hasLoaded, service != nil else { return }
        hasLoaded = true
        await reload()
    }

    func reload() async {
        guard let service else { return }
        state = .loading
        actionError = nil
        actionNotice = nil
        updatingWorkoutId = nil
        dailyState = nil
        planState = nil
        (workoutsState, proposalsState) = (nil, nil)
        targetsState = nil
        (mealPlanState, nextMealPlan, refuelGuidance, weeklyReview) = (nil, nil, nil, nil)
        profileState = nil
        connectionsState = nil
        recipes = [:]
        statusOverrides = [:]
        (shopList, shopTotalCents) = (nil, nil)
        earlierHrv = []
        refreshes = RefreshTracker()
        activeStreams = 8
        let today = TrainingFormat.todayLocalDate(now: now())
        await withTaskGroup(of: Void.self) { group in
            group.addTask {
                let stream = service.daily(from: today, to: today)
                await self.consumeDaily(stream)
            }
            group.addTask {
                await self.consumePlan(service.activePlan())
            }
            group.addTask {
                let query = WorkoutListQuery(from: today, to: today)
                await self.consumeWorkouts(service.workouts(query: query))
            }
            group.addTask {
                await self.consumeProposals(service.pendingProposals())
            }
            group.addTask {
                let stream = service.nutritionTargets(from: today, to: today)
                await self.consumeTargets(stream)
            }
            group.addTask {
                await self.consumeMealPlan(service.currentMealPlan())
            }
            group.addTask {
                await self.consumeNextMealPlan(service.nextMealPlan())
            }
            group.addTask { await self.consumeRefuel(service.refuel()) }
            group.addTask { await self.consumeReview(service.weeklyReview(weekStart: nil)) }
            group.addTask {
                await self.consumeProfile(service.profile())
            }
            group.addTask {
                await self.consumeConnections(service.connections())
            }
            group.addTask { await self.refreshShop() }
            group.addTask {
                let start = TodayRules.hrvBaselineStart(today: today)
                await self.consumeHrvBaseline(service.daily(from: start, to: today), today: today)
            }
        }
        await loadRecipes(service: service, today: today)
        recomputeState()
    }

    /// Reads the newest grocery list and its estimate for the Shop tile. It never holds back or
    /// fails the screen, so it is not one of the streams Today waits on.
    func refreshShop() async {
        guard let shop else { return }
        for await update in shop.lists() {
            if refreshes.record("shopList", update) { continue }
            switch update {
            case .content(let data, _):
                shopList = data.lists.first
            case .empty:
                shopList = nil
            case .loading, .error, .refreshFailed:
                continue
            }
            recomputeState()
        }
        guard let list = shopList else { return }
        for await update in shop.estimate(listId: list.id) {
            refreshes.record("shopEstimate", update)
            if case .content(let estimate, _) = update {
                shopTotalCents = ShopReceipt.hasPriced(estimate.items.map(\.estimate.basis))
                    ? estimate.totalCents
                    : nil
                recomputeState()
            }
        }
    }

    func markDone() async {
        await updateTodayWorkout(status: .done)
    }

    func skip() async {
        await updateTodayWorkout(status: .skipped)
    }
}

extension TodayViewModel {
    private func updateTodayWorkout(status: PlannedWorkoutStatus) async {
        guard let service,
              case .content(let plan, _) = planState,
              let planned = todayPlannedWorkout(in: plan)
        else {
            return
        }
        actionError = nil
        actionNotice = nil
        updatingWorkoutId = planned.id
        recomputeState()
        let body = UpdatePlannedWorkoutBody(status: status)
        let result = await service.updatePlannedWorkout(
            planId: plan.id,
            workoutId: planned.id,
            body: body
        )
        updatingWorkoutId = nil
        switch result {
        case .success:
            statusOverrides[planned.id] = status
        case .offline:
            statusOverrides[planned.id] = status
            actionNotice = "Saved. This update will sync when you're back online."
        case .failure(let error):
            actionError = "Could not update the workout: \(error.message)"
        }
        recomputeState()
    }
}

extension TodayViewModel {
    /// Like the shop, the baseline never holds back or fails the screen.
    private func consumeHrvBaseline(_ stream: AsyncStream<Loadable<DailyResponse>>, today: String) async {
        for await update in stream {
            if refreshes.record("hrv", update) { continue }
            guard case .content(let daily, _) = update else { continue }
            earlierHrv = daily.days.filter { $0.date < today }.compactMap(\.hrvMs)
            recomputeState()
        }
    }

    /// Like the shop, next week's plan never holds back or fails the screen: usually there is none.
    private func consumeNextMealPlan(_ stream: AsyncStream<Loadable<MealPlan>>) async {
        for await update in stream {
            switch update {
            case .content(let plan, _):
                nextMealPlan = plan
            case .error(.api(let error)) where error.code == .notFound:
                nextMealPlan = nil
            case .loading, .empty, .error, .refreshFailed:
                continue
            }
            recomputeState()
        }
    }

    private func consumeDaily(_ stream: AsyncStream<Loadable<DailyResponse>>) async {
        for await update in stream {
            if case .loading = update { continue }
            if refreshes.record("daily", update) { continue }
            dailyState = update
            recomputeState()
        }
        finishStream()
    }

    private func consumePlan(_ stream: AsyncStream<Loadable<TrainingPlan>>) async {
        for await update in stream {
            if case .loading = update { continue }
            if refreshes.record("plan", update) { continue }
            planState = update
            recomputeState()
        }
        finishStream()
    }

    private func consumeWorkouts(_ stream: AsyncStream<Loadable<WorkoutListResponse>>) async {
        for await update in stream {
            if case .loading = update { continue }
            if refreshes.record("workouts", update) { continue }
            workoutsState = update
            recomputeState()
        }
        finishStream()
    }

    private func consumeProposals(_ stream: AsyncStream<Loadable<ProposalListResponse>>) async {
        for await update in stream {
            if case .loading = update { continue }
            if refreshes.record("proposals", update) { continue }
            proposalsState = update
            recomputeState()
        }
        finishStream()
    }

    private func consumeTargets(_ stream: AsyncStream<Loadable<NutritionTargetsResponse>>) async {
        for await update in stream {
            if case .loading = update { continue }
            if refreshes.record("targets", update) { continue }
            targetsState = update
            recomputeState()
        }
        finishStream()
    }

    private func consumeMealPlan(_ stream: AsyncStream<Loadable<MealPlan>>) async {
        for await update in stream {
            if case .loading = update { continue }
            if refreshes.record("mealPlan", update) { continue }
            mealPlanState = update
            recomputeState()
        }
        finishStream()
    }

    private func consumeProfile(_ stream: AsyncStream<Loadable<MeResponse>>) async {
        for await update in stream {
            if case .loading = update { continue }
            if refreshes.record("profile", update) { continue }
            profileState = update
            recomputeState()
        }
        finishStream()
    }

    private func consumeConnections(_ stream: AsyncStream<Loadable<ConnectionListResponse>>) async {
        for await update in stream {
            if case .loading = update { continue }
            if refreshes.record("connections", update) { continue }
            connectionsState = update
            recomputeState()
        }
        finishStream()
    }

    private func loadRecipes(service: any TodayServicing, today: String) async {
        guard let day = mealDay(today) else {
            return
        }
        let ids = Set(day.meals.map(\.recipeId)).filter { recipes[$0] == nil }
        guard !ids.isEmpty else { return }
        await withTaskGroup(of: Void.self) { group in
            for id in ids {
                group.addTask {
                    for await update in service.recipe(id: id) {
                        if case .loading = update { continue }
                        await self.applyRecipe(id: id, update: update)
                    }
                }
            }
        }
    }

    private func applyRecipe(id: String, update: Loadable<Recipe>) {
        refreshes.record("recipe.\(id)", update)
        if case .content(let recipe, _) = update {
            recipes[id] = recipe
            recomputeState()
        }
    }

    private func finishStream() {
        activeStreams = max(0, activeStreams - 1)
        recomputeState()
        if activeStreams == 0, isRefreshDue {
            isRefreshDue = false
            Task { await refreshTraining() }
        }
    }
}
