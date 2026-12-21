import Foundation
import Testing
@testable import Fuelstride
@testable import FuelstrideKit

@MainActor
@Suite struct FuelAddWeekViewModelTests {
    @Test func startsReadyForAWeekWithMeals() {
        let model = FuelAddWeekViewModel(
            services: FuelTestHarness().services,
            plan: FuelTestData.weekSummary
        )
        #expect(model.state == .ready(FuelTestData.weekSummary))
    }

    @Test func planWithoutMealsIsEmpty() {
        let emptyPlan = FuelWeekSummary(mealPlanId: FuelTestData.planId, weekStart: "2026-12-21", mealCount: 0)
        let model = FuelAddWeekViewModel(
            services: FuelTestHarness().services,
            plan: emptyPlan
        )
        #expect(model.state == .empty)
    }

    @Test func addShowsAddingAndThenTheList() async {
        let harness = FuelTestHarness()
        let gate = FuelGate()
        harness.grocery.createGate = gate
        var changes = 0
        let model = FuelAddWeekViewModel(
            services: harness.services,
            plan: FuelTestData.weekSummary
        ) { changes += 1 }
        let task = Task { await model.add() }
        await gate.waitUntilEntered()
        #expect(model.state == .adding(FuelTestData.weekSummary))
        await gate.open()
        await task.value

        #expect(model.state == .added(FuelTestData.groceryList))
        #expect(changes == 1)
        let body = harness.grocery.createBodies.first
        #expect(body?.title == "Week of 21/12/2026")
        #expect(body?.mealPlanId == FuelTestData.planId)
        #expect(body?.retailer == nil)
    }

    @Test func addOfflineIsAnError() async {
        let harness = FuelTestHarness()
        harness.grocery.createResult = .offline
        var changes = 0
        let model = FuelAddWeekViewModel(
            services: harness.services,
            plan: FuelTestData.weekSummary
        ) { changes += 1 }
        await model.add()
        #expect(model.state == .error(.offline))
        #expect(changes == 0)
    }

    @Test func addApiErrorIsShown() async {
        let harness = FuelTestHarness()
        harness.grocery.createResult = .failure(apiFailure(.internalError, "Could not build list"))
        let model = FuelAddWeekViewModel(services: harness.services, plan: FuelTestData.weekSummary)
        await model.add()
        #expect(model.state == .error(.api("Could not build list")))
    }

    @Test func retryAddsAgainAfterAnError() async {
        let harness = FuelTestHarness()
        harness.grocery.createResult = .offline
        let model = FuelAddWeekViewModel(services: harness.services, plan: FuelTestData.weekSummary)
        await model.add()
        #expect(model.state == .error(.offline))
        harness.grocery.createResult = .success(FuelTestData.groceryList)
        await model.retry()
        #expect(model.state == .added(FuelTestData.groceryList))
        #expect(harness.grocery.createBodies.count == 2)
    }

    @Test func addIsIgnoredWhenNotReady() async {
        let harness = FuelTestHarness()
        harness.grocery.createResult = .offline
        let model = FuelAddWeekViewModel(services: harness.services, plan: FuelTestData.weekSummary)
        await model.add()
        #expect(model.state == .error(.offline))
        await model.add()
        #expect(harness.grocery.createBodies.count == 1)

        let emptyModel = FuelAddWeekViewModel(
            services: harness.services,
            plan: FuelWeekSummary(mealPlanId: FuelTestData.planId, weekStart: "2026-12-21", mealCount: 0)
        )
        await emptyModel.add()
        #expect(harness.grocery.createBodies.count == 1)
    }
}
