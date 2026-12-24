import Foundation
import FuelstrideKit
import Observation

/// Loads the active meal plan and nutrition targets for the Fuel home screen.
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

    private var loadedPlan: MealPlan?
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
        loadedPlan = nil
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
            guard plan.days.contains(where: { !$0.meals.isEmpty }) else {
                state = .empty
                return
            }
            await loadContent(for: plan, planStale: planStale)
        }
    }

    func selectDay(_ date: String) async {
        guard let plan = loadedPlan, date != selectedDate else { return }
        selectedDate = date
        let day = plan.days.first { $0.date == date }
        let ids = day?.meals.map(\.recipeId) ?? []
        let result = await loadRecipes(ids: ids)
        if let error = result.error {
            state = .error(error)
            return
        }
        let model = makeModel(plan: plan, recipes: result.recipes)
        state = .content(model, isStale: currentStale || result.isStale)
    }

    private func loadContent(for plan: MealPlan, planStale: Bool) async {
        loadedPlan = plan
        currentStale = planStale
        // One day past the week, so Sunday's headline knows about Monday's session.
        let lastDate = FuelCalendar.addDays(7, to: plan.weekStart)
        async let targetsTask = settledState(
            services.nutrition.targets(from: plan.weekStart, to: lastDate)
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
        selectedDate = initialDate(in: plan)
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
        if let todayPlan = plan.days.first(where: { $0.date == today && !$0.meals.isEmpty }) {
            return todayPlan.date
        }
        let sorted = plan.days.sorted { $0.date < $1.date }
        if let firstWithMeals = sorted.first(where: { !$0.meals.isEmpty }) {
            return firstWithMeals.date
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
        let choices = FuelCalendar.weekDates(from: plan.weekStart).map { date in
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
                : nil
        )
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
