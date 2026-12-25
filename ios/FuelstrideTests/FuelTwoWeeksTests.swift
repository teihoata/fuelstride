import Foundation
@testable import FuelstrideKit
import Testing
@testable import Fuelstride

@MainActor
@Suite struct FuelTwoWeeksTests {
    private let nextId = "01936c8e-1c2a-7000-8000-000000000019"

    private var nextPlan: MealPlan {
        MealPlan(
            id: nextId,
            userId: FuelTestData.userId,
            weekStart: "2026-12-28",
            status: .active,
            days: [
                MealPlanDay(
                    date: "2026-12-29",
                    meals: [MealEntry(slot: .dinner, recipeId: FuelTestData.secondRecipeId, servings: 1)]
                )
            ]
        )
    }

    private var midWeekPlan: MealPlan {
        MealPlan(
            id: FuelTestData.planId,
            userId: FuelTestData.userId,
            weekStart: "2026-12-24",
            status: .active,
            days: ["2026-12-24", "2026-12-28"].map { date in
                MealPlanDay(
                    date: date,
                    meals: [MealEntry(slot: .breakfast, recipeId: FuelTestData.recipeId, servings: 1)]
                )
            }
        )
    }

    private func loaded(_ harness: FuelTestHarness, today: String = FuelTestData.today) async -> FuelViewModel {
        let model = FuelViewModel(services: harness.services, today: today)
        await model.load()
        return model
    }

    private func content(_ model: FuelViewModel) throws -> FuelDayModel {
        guard case .content(let day, _) = model.state else {
            throw FuelTwoWeeksFailure.noContent
        }
        return day
    }

    @Test func oneWeekHasNoSwitcher() async throws {
        let model = await loaded(FuelTestHarness())
        #expect(try content(model).weeks.map(\.title) == ["This week"])
        #expect(model.refreshFailure == nil)
    }

    @Test func theSecondWeekIsReachedAndItsPlanIsTheOneOnScreen() async throws {
        let harness = FuelTestHarness()
        harness.nutrition.nextPlanResult = .content(nextPlan, isStale: false)
        let model = await loaded(harness)
        #expect(try content(model).weeks.map(\.title) == ["This week", "Next week"])
        #expect(try content(model).plan.mealPlanId == FuelTestData.planId)

        await model.selectWeek(nextId)
        let day = try content(model)
        #expect(day.plan.mealPlanId == nextId)
        #expect(day.plan.title == "Week of 28/12/2026")
        #expect(day.selectedDate == "2026-12-29")
        #expect(day.dayChoices.first?.dayNumber == 28)
        #expect(day.meals.map(\.title) == ["Beans on toast"])
        #expect(day.startsText == "This plan starts 28/12/2026.")

        // Reloading, as after a swap, stays on the week that was open.
        await model.load()
        #expect(try content(model).selectedDate == "2026-12-29")
    }

    @Test func aWeekThatStartedMidWeekEndsWhereTheNextBegins() async throws {
        let harness = FuelTestHarness()
        harness.nutrition.planResult = .content(midWeekPlan, isStale: false)
        harness.nutrition.nextPlanResult = .content(nextPlan, isStale: false)
        let model = await loaded(harness, today: "2026-12-24")
        #expect(try content(model).dayChoices.map(\.dayNumber) == [24, 25, 26, 27])
        await model.selectWeek(nextId)
        #expect(try content(model).plan.mealPlanId == nextId)
    }

    @Test func theEarlierWeekOpensOnItsOwnDayWhenBothHaveMealsOnTheHandover() async throws {
        let harness = FuelTestHarness()
        harness.nutrition.planResult = .content(midWeekPlan, isStale: false)
        harness.nutrition.nextPlanResult = .content(nextPlan, isStale: false)
        let model = await loaded(harness, today: "2026-12-28")
        await model.selectWeek(FuelTestData.planId)
        #expect(try content(model).plan.mealPlanId == FuelTestData.planId)
        #expect(try content(model).selectedDate == "2026-12-24")
    }

    @Test func aNextWeekOnItsOwnIsNamedAsNextWeek() async throws {
        let harness = FuelTestHarness()
        harness.nutrition.planResult = .content(nextPlan, isStale: false)
        let model = await loaded(harness)
        #expect(try content(model).weeks.map(\.title) == ["Next week"])
        #expect(try content(model).startsText == "This plan starts 28/12/2026.")
    }

    @Test func aFailureToReadNextWeekIsSaid() async throws {
        let harness = FuelTestHarness()
        harness.nutrition.nextPlanResult = .error(.api(APIError(code: .internalError, message: "Broken")))
        let model = await loaded(harness)
        #expect(try content(model).weeks.count == 1)
        #expect(model.refreshFailure != nil)
    }
}

private enum FuelTwoWeeksFailure: Error {
    case noContent
}
