import Foundation
import FuelstrideKit
import Observation

/// Loads the accepted meal plans and nutrition targets for the Fuel home screen.
@MainActor
@Observable
final class FuelViewModel {
    let services: FuelServices
    private let today: String

    private(set) var state: FuelScreenState<FuelDayModel>
    private(set) var selectedDate = ""
    private(set) var hasLoaded = false
    /// Why some of what is on screen is saved data that could not be refreshed.
    private(set) var refreshFailure: LoadError?

    /// This week's plan, then next week's when one is accepted.
    private var loadedPlans: [MealPlan] = []
    private var loadedTargets: [NutritionTargets] = []
    private var targetsUnavailable = false
    private var noPlan = false
    private var loadedEnergyUnit: EnergyUnit = .kJ
    private var loadedHouseholdSize = 1
    private var currentStale = false

    init(
        services: FuelServices,
        today: String = FuelCalendar.today(),
        initialState: FuelScreenState<FuelDayModel>? = nil
    ) {
        self.services = services
        self.today = today
        self.state = initialState ?? .loading
        if let initialState {
            hasLoaded = true
            if case .content(let model, let isStale) = initialState {
                selectedDate = model.selectedDate
                refreshFailure = isStale ? .offline : nil
            }
        }
    }

    func loadIfNeeded() async {
        guard !hasLoaded else { return }
        await load()
    }

    func load() async {
        hasLoaded = true
        state = .loading
        loadedPlans = []
        loadedTargets = []
        targetsUnavailable = false
        noPlan = false
        currentStale = false
        refreshFailure = nil

        let planLoadable = await settle(services.nutrition.currentMealPlan())
        switch screenState(from: planLoadable) {
        case .loading:
            state = .loading
        case .empty:
            state = .empty
        case .error(let error):
            state = .error(error)
        case .content(let plan, let planStale):
            let (next, nextStale) = await loadNextPlan()
            let plans = ([plan] + [next].compactMap { $0 }).filter { plan in
                plan.days.contains { !$0.meals.isEmpty }
            }
            guard !plans.isEmpty else {
                state = .empty
                return
            }
            await loadContent(for: plans, planStale: planStale || nextStale)
        }
    }

    func selectDay(_ date: String) async {
        guard date != selectedDate, let plan = plan(holding: date) else { return }
        selectedDate = date
        await showSelectedDay(of: plan)
    }

    /// Turns the day strip to another accepted week, on today or its first day with meals.
    func selectWeek(_ mealPlanId: String) async {
        guard let plan = loadedPlans.first(where: { $0.id == mealPlanId }) else { return }
        await selectDay(initialDate(in: plan))
    }

    private func plan(holding date: String) -> MealPlan? {
        loadedPlans.first { dates(of: $0).contains(date) }
    }

    /// The days a plan is shown for: an earlier week that started mid-week ends where the next begins.
    private func dates(of plan: MealPlan) -> [String] {
        let later = loadedPlans.map(\.weekStart).filter { $0 > plan.weekStart }.min()
        return FuelCalendar.weekDates(from: plan.weekStart).filter { date in later.map { date < $0 } ?? true }
    }

    /// Having no next week is the usual answer, not a fault to report.
    private func loadNextPlan() async -> (MealPlan?, Bool) {
        let settled = await settledState(services.nutrition.nextMealPlan())
        if let failure = settled.failure {
            note(failure)
        }
        switch settled.state {
        case .content(let plan, let isStale):
            return (plan, isStale)
        case .error(let error) where !FuelScreenError.isNotFound(error):
            note(error)
            return (nil, false)
        case .loading, .refreshFailed, .empty, .error:
            return (nil, false)
        }
    }

    private func loadContent(for plans: [MealPlan], planStale: Bool) async {
        loadedPlans = plans
        currentStale = planStale
        let first = plans[0]
        // One day past the last week, so its Sunday's headline knows about Monday's session.
        let lastDate = FuelCalendar.addDays(7, to: plans.last?.weekStart ?? first.weekStart)
        async let targetsTask = settledState(
            services.nutrition.targets(from: first.weekStart, to: lastDate)
        )
        async let accountTask = settledState(services.account.me())
        // Not noted as a failed refresh: having no plan is an answer, not a fault.
        async let trainingPlanTask = settledState(services.trainingPlan.activePlan())
        let (targets, account) = await (targetsTask, accountTask)
        noPlan = TodayStatement.isNoPlan(await trainingPlanTask.state)
        note(targets.failure)
        note(account.failure)
        let (targetsLoadable, accountLoadable) = (targets.state, account.state)
        applyTargets(targetsLoadable)
        applyAccount(accountLoadable)
        // A reload after a swap or a new week stays on the day that was open.
        let kept = plan(holding: selectedDate)
        // Offline after Monday, the saved "next" week is the one that holds today.
        let opening = kept ?? plan(holding: today) ?? first
        if kept == nil {
            selectedDate = initialDate(in: opening)
        }
        await showSelectedDay(of: opening)
    }

    private func showSelectedDay(of plan: MealPlan) async {
        let day = plan.days.first { $0.date == selectedDate }
        let ids = day?.meals.map(\.recipeId) ?? []
        let result = await loadRecipes(ids: ids)
        if let error = result.error {
            state = .error(error)
            return
        }
        let model = makeModel(plan: plan, recipes: result.recipes)
        state = .content(model, isStale: currentStale || result.isStale)
    }

    private func settle<Value: Sendable>(_ stream: AsyncStream<Loadable<Value>>) async -> Loadable<Value> {
        let settled = await settledState(stream)
        note(settled.failure)
        return settled.state
    }

    private func note(_ failure: LoadError?) {
        if let failure, refreshFailure != .offline {
            refreshFailure = failure
        }
    }

    private func applyTargets(_ loadable: Loadable<NutritionTargetsResponse>) {
        switch loadable {
        case .loading, .refreshFailed:
            break
        case .empty:
            loadedTargets = []
            targetsUnavailable = false
        case .error:
            loadedTargets = []
            targetsUnavailable = true
        case .content(let response, let isStale):
            loadedTargets = response.targets
            if isStale {
                currentStale = true
            }
        }
    }

    private func applyAccount(_ loadable: Loadable<MeResponse>) {
        if case .content(let response, let isStale) = loadable {
            loadedEnergyUnit = response.profile.energyUnit
            loadedHouseholdSize = response.profile.householdSize
            if isStale {
                currentStale = true
            }
        }
    }

    private func initialDate(in plan: MealPlan) -> String {
        // Only days this week is shown for: a date it shares with the next week belongs to that one.
        let shown = Set(dates(of: plan))
        let planned = plan.days.filter { shown.contains($0.date) && !$0.meals.isEmpty }.map(\.date).sorted()
        if planned.contains(today) {
            return today
        }
        if let first = planned.first {
            return first
        }
        return plan.weekStart
    }

    private func loadRecipes(ids: [String]) async -> FuelRecipeLoadResult {
        var found: [String: Recipe] = [:]
        var stale = false
        for id in Array(Set(ids)).sorted() {
            let loaded = await settle(services.nutrition.recipe(id: id))
            switch loaded {
            case .loading, .refreshFailed:
                continue
            case .empty:
                return FuelRecipeLoadResult(
                    recipes: found,
                    isStale: stale,
                    error: .api("Recipe not found")
                )
            case .error(let error):
                if FuelScreenError.isNotFound(error) {
                    return FuelRecipeLoadResult(
                        recipes: found,
                        isStale: stale,
                        error: .api("Recipe not found")
                    )
                }
                return FuelRecipeLoadResult(
                    recipes: found,
                    isStale: stale,
                    error: FuelScreenError(error)
                )
            case .content(let recipe, let isStale):
                found[id] = recipe
                if isStale {
                    stale = true
                }
            }
        }
        if !ids.allSatisfy({ found[$0] != nil }) {
            return FuelRecipeLoadResult(
                recipes: found,
                isStale: stale,
                error: .api("A recipe could not be loaded")
            )
        }
        return FuelRecipeLoadResult(recipes: found, isStale: stale, error: nil)
    }

    private func makeModel(plan: MealPlan, recipes: [String: Recipe]) -> FuelDayModel {
        let day = plan.days.first { $0.date == selectedDate }
        let meals = makeMeals(day: day, recipes: recipes)
        let choices = dates(of: plan).map { date in
            FuelDayChoice(
                id: date,
                weekday: FuelCalendar.weekdayShort(date),
                dayNumber: FuelCalendar.dayNumber(date),
                isToday: date == today,
                hasMeals: plan.days.contains { $0.date == date && !$0.meals.isEmpty }
            )
        }
        let totalMeals = plan.days.reduce(0) { $0 + $1.meals.count }
        let summary = FuelWeekSummary(
            mealPlanId: plan.id,
            weekStart: plan.weekStart,
            mealCount: totalMeals
        )
        let tomorrow = FuelCalendar.addDays(1, to: selectedDate)
        let tomorrowDayType = loadedTargets.first { $0.date == tomorrow }?.dayType
        return FuelDayModel(
            plan: summary,
            selectedDate: selectedDate,
            dayChoices: choices,
            targets: loadedTargets.first { $0.date == selectedDate },
            targetsUnavailable: targetsUnavailable,
            meals: meals,
            energyUnit: loadedEnergyUnit,
            tomorrowDayType: tomorrowDayType,
            noPlan: noPlan,
            startsText: plan.weekStart > today
                ? "This plan starts \(FuelCalendar.displayDate(plan.weekStart))."
                : nil,
            weeks: loadedPlans.map { FuelWeekChoice(id: $0.id, title: weekTitle($0.weekStart)) }
        )
    }

    private func weekTitle(_ weekStart: String) -> String {
        let thisMonday = FuelCalendar.weekStart(for: today)
        let monday = FuelCalendar.weekStart(for: weekStart)
        if monday == thisMonday { return "This week" }
        if monday == FuelCalendar.addDays(7, to: thisMonday) { return "Next week" }
        return "From \(FuelCalendar.displayDate(weekStart))"
    }

    private func makeMeals(day: MealPlanDay?, recipes: [String: Recipe]) -> [FuelMealCard] {
        guard let day else { return [] }
        return day.meals.enumerated().compactMap { index, meal in
            guard let recipe = recipes[meal.recipeId] else { return nil }
            let identifier = "\(day.date)-\(index)-\(meal.slot.rawValue)-\(meal.recipeId)"
            return FuelMealCard(
                id: identifier,
                slot: meal.slot,
                recipeId: meal.recipeId,
                servings: meal.servings,
                title: recipe.title,
                timeMinutes: recipe.timeMin,
                perServing: recipe.perServing,
                tags: recipe.tags.map(RecipeTagText.text),
                ingredients: recipe.ingredients,
                householdSize: loadedHouseholdSize
            )
        }
    }
}

private struct FuelRecipeLoadResult {
    let recipes: [String: Recipe]
    let isStale: Bool
    let error: FuelScreenError?
}
