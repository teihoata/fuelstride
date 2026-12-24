import Foundation
import Testing
@testable import Fuelstride
@testable import FuelstrideKit

@MainActor
@Suite struct FuelViewModelTests {
    @Test func startsLoading() {
        let model = FuelViewModel(services: FuelTestHarness().services, today: FuelTestData.today)
        #expect(model.state == .loading)
        #expect(!model.hasLoaded)
    }

    @Test func loadShowsContentForToday() async {
        let harness = FuelTestHarness()
        let model = FuelViewModel(services: harness.services, today: FuelTestData.today)
        await model.load()

        guard case .content(let day, let isStale) = model.state else {
            Issue.record("Expected content state")
            return
        }
        #expect(!isStale)
        #expect(day.selectedDate == "2026-12-21")
        #expect(day.dateText == "21/12/2026")
        #expect(day.plan.title == "Week of 21/12/2026")
        #expect(day.plan.mealCount == 3)
        #expect(day.dayChoices.count == 7)
        #expect(day.dayChoices.first?.weekday == "Mon")
        #expect(day.dayChoices.first?.dayNumber == 21)
        #expect(day.dayChoices.first?.isToday == true)
        #expect(day.dayChoices.first?.hasMeals == true)
        #expect(day.dayChoices.last?.hasMeals == false)
        #expect(day.targets?.dayType == .hard)
        #expect(day.dayTypeTitle == "Hard day")
        #expect(day.dayTypeExplanation?.isEmpty == false)
        #expect(day.targetsUnavailable == false)
        #expect(day.meals.count == 2)
        #expect(day.meals.first?.title == "Overnight oats with berries")
        #expect(day.meals.first?.slotTitle == "Breakfast")
        #expect(day.meals.last?.title == "Beans on toast")
        #expect(day.meals.last?.servings == 2)
        // A household of two cooks twice the portions; the cards stay one person's.
        #expect(day.meals.map(\.cookServings) == [2, 4])
        #expect(day.energyUnit == .kJ)
        #expect(harness.nutrition.targetsCallCount == 1)
        #expect(harness.nutrition.planCallCount == 1)
    }

    @Test func saysNoPlanOnlyOnceTheServerHasSaidSo() async {
        for (plan, expected) in [(Loadable<TrainingPlan>.empty, true), (.error(.offline), false)] {
            let harness = FuelTestHarness()
            harness.trainingPlan.result = plan
            let model = FuelViewModel(services: harness.services, today: FuelTestData.today)
            await model.load()
            guard case .content(let day, _) = model.state else {
                Issue.record("Expected content")
                return
            }
            #expect(day.noPlan == expected)
        }
    }

    @Test func staleContentIsMarked() async {
        let harness = FuelTestHarness()
        harness.nutrition.planResult = .content(FuelTestData.mealPlan, isStale: true)
        harness.nutrition.targetsResult = .content(FuelTestData.targetsResponse, isStale: true)
        harness.account.meResult = .content(FuelTestData.meResponse, isStale: true)
        harness.nutrition.recipeResults = [
            FuelTestData.recipeId: .content(FuelTestData.oats, isStale: true),
            FuelTestData.secondRecipeId: .content(FuelTestData.beans, isStale: true)
        ]
        let model = FuelViewModel(services: harness.services, today: FuelTestData.today)
        await model.load()

        guard case .content(_, let isStale) = model.state else {
            Issue.record("Expected content state")
            return
        }
        #expect(isStale)
    }

    @Test func missingMealPlanIsEmpty() async {
        for result in [
            Loadable<MealPlan>.empty,
            Loadable<MealPlan>.error(.api(APIError(code: .notFound, message: "No active plan")))
        ] {
            let harness = FuelTestHarness()
            harness.nutrition.planResult = result
            let model = FuelViewModel(services: harness.services, today: FuelTestData.today)
            await model.load()
            #expect(model.state == .empty)
        }
    }

    @Test func planWithoutMealsIsEmpty() async {
        let harness = FuelTestHarness()
        harness.nutrition.planResult = .content(FuelTestData.emptyPlan, isStale: false)
        let model = FuelViewModel(services: harness.services, today: FuelTestData.today)
        await model.load()
        #expect(model.state == .empty)
    }

    @Test func offlineErrorWithoutCache() async {
        let harness = FuelTestHarness()
        harness.nutrition.planResult = .error(.offline)
        let model = FuelViewModel(services: harness.services, today: FuelTestData.today)
        await model.load()
        #expect(model.state == .error(.offline))
    }

    @Test func apiErrorIsShown() async {
        let harness = FuelTestHarness()
        harness.nutrition.planResult = .error(.api(apiFailure(.internalError, "The kitchen is closed")))
        let model = FuelViewModel(services: harness.services, today: FuelTestData.today)
        await model.load()
        #expect(model.state == .error(.api("The kitchen is closed")))
    }

    @Test func targetsFailureKeepsMealsVisible() async {
        let harness = FuelTestHarness()
        harness.nutrition.targetsResult = .error(.api(apiFailure(.internalError, "Targets down")))
        let model = FuelViewModel(services: harness.services, today: FuelTestData.today)
        await model.load()

        guard case .content(let day, let isStale) = model.state else {
            Issue.record("Expected content state")
            return
        }
        #expect(!isStale)
        #expect(day.targets == nil)
        #expect(day.targetsUnavailable)
        #expect(day.meals.count == 2)
    }

    @Test func accountFailureDefaultsToKilojoules() async {
        let harness = FuelTestHarness()
        harness.account.meResult = .error(.offline)
        let model = FuelViewModel(services: harness.services, today: FuelTestData.today)
        await model.load()

        guard case .content(let day, _) = model.state else {
            Issue.record("Expected content state")
            return
        }
        #expect(day.energyUnit == .kJ)
    }

    @Test func energyUnitComesFromProfile() async {
        let harness = FuelTestHarness()
        let profile = Profile(
            userId: FuelTestData.userId,
            displayName: "Alex Tane",
            birthYear: 1990,
            sex: .unspecified,
            heightCm: 175,
            weightKg: 72.5,
            timeZone: "Pacific/Auckland",
            locale: "en-NZ",
            energyUnit: .kcal,
            dietary: FuelTestData.profile.dietary,
            householdSize: 2,
            weeklyGroceryBudgetCents: 18000
        )
        harness.account.meResult = .content(
            MeResponse(user: FuelTestData.meResponse.user, profile: profile),
            isStale: false
        )
        let model = FuelViewModel(services: harness.services, today: FuelTestData.today)
        await model.load()

        guard case .content(let day, _) = model.state else {
            Issue.record("Expected content state")
            return
        }
        #expect(day.energyUnit == .kcal)
    }

    @Test func recipeFailureIsAnError() async {
        let harness = FuelTestHarness()
        harness.nutrition.recipeResults = [FuelTestData.recipeId: .error(.offline)]
        let model = FuelViewModel(services: harness.services, today: FuelTestData.today)
        await model.load()
        #expect(model.state == .error(.offline))

        harness.nutrition.recipeResults = [
            FuelTestData.recipeId: .error(.api(apiFailure(.notFound, "Missing recipe")))
        ]
        let missing = FuelViewModel(services: harness.services, today: FuelTestData.today)
        await missing.load()
        #expect(missing.state == .error(.api("Recipe not found")))
    }

    @Test func selectDayUpdatesTargetsAndMeals() async {
        let harness = FuelTestHarness()
        let model = FuelViewModel(services: harness.services, today: FuelTestData.today)
        await model.load()

        await model.selectDay("2026-12-22")
        guard case .content(let day, _) = model.state else {
            Issue.record("Expected content state")
            return
        }
        #expect(day.selectedDate == "2026-12-22")
        #expect(day.dateText == "22/12/2026")
        #expect(day.targets?.dayType == .rest)
        #expect(day.meals.count == 1)
        #expect(day.meals.first?.title == "Overnight oats with berries")

        await model.selectDay("2026-12-23")
        guard case .content(let emptyDay, _) = model.state else {
            Issue.record("Expected content state for an empty day")
            return
        }
        #expect(emptyDay.selectedDate == "2026-12-23")
        #expect(emptyDay.meals.isEmpty)
        #expect(emptyDay.targets == nil)
    }

    @Test func selectDaySameDayDoesNothing() async {
        let harness = FuelTestHarness()
        let model = FuelViewModel(services: harness.services, today: FuelTestData.today)
        await model.load()
        let calls = harness.nutrition.recipeCallIds.count
        await model.selectDay("2026-12-21")
        #expect(harness.nutrition.recipeCallIds.count == calls)
    }

    @Test func selectDayRecipeFailureIsAnError() async {
        let harness = FuelTestHarness()
        let model = FuelViewModel(services: harness.services, today: FuelTestData.today)
        await model.load()
        harness.nutrition.recipeResults[FuelTestData.recipeId] = .error(.offline)
        await model.selectDay("2026-12-22")
        #expect(model.state == .error(.offline))
    }

    @Test func defaultsToFirstDayWithMealsWhenTodayIsEmpty() async {
        let harness = FuelTestHarness()
        let model = FuelViewModel(services: harness.services, today: "2026-12-23")
        await model.load()
        guard case .content(let day, _) = model.state else {
            Issue.record("Expected content state")
            return
        }
        #expect(day.selectedDate == "2026-12-21")
        #expect(day.dayChoices.filter(\.isToday).map(\.id) == ["2026-12-23"])
        #expect(day.dayChoices.first { $0.id == "2026-12-23" }?.hasMeals == false)
    }

    @Test func loadIfNeededRunsOnce() async {
        let harness = FuelTestHarness()
        let model = FuelViewModel(services: harness.services, today: FuelTestData.today)
        await model.loadIfNeeded()
        await model.loadIfNeeded()
        #expect(harness.nutrition.planCallCount == 1)
        #expect(model.hasLoaded)
    }
}
