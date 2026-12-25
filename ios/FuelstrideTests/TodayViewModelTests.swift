import Foundation
@testable import FuelstrideKit
import Testing
@testable import Fuelstride

@MainActor
@Suite struct TodayViewModelTests {
    private func loadFullData(into service: FakeTodayService, isStale: Bool = false) throws {
        let daily = try TestFixtures.daily()
        service.dailyStream = TestFixtures.stream([.loading, .content(daily, isStale: isStale)])
        let plan = try TestFixtures.plan()
        service.planStream = TestFixtures.stream([.loading, .content(plan, isStale: isStale)])
        let workout = try TestFixtures.workout()
        service.workoutsStream = TestFixtures.stream([
            .loading,
            .content(WorkoutListResponse(items: [workout], nextCursor: nil), isStale: isStale)
        ])
        let proposal = try TestFixtures.proposal()
        service.proposalsStream = TestFixtures.stream([
            .loading,
            .content(TestFixtures.proposalsPage([proposal]), isStale: isStale)
        ])
        service.targetsStream = TestFixtures.stream([
            .loading,
            .content(try TestTrainFixtures.targets(), isStale: isStale)
        ])
        service.mealPlanStream = TestFixtures.stream([
            .loading,
            .content(try TestTrainFixtures.mealPlan(), isStale: isStale)
        ])
        service.recipeStreams["recipe-1"] = [.loading, .content(try TestTrainFixtures.recipe(), isStale: isStale)]
        service.profileStream = TestFixtures.stream([
            .loading,
            .content(try TestFixtures.me(), isStale: isStale)
        ])
        service.connectionsStream = TestFixtures.stream([
            .loading,
            .content(try TestTrainFixtures.connections(), isStale: isStale)
        ])
    }

    private func loadedModel(_ service: FakeTodayService) async -> TodayViewModel {
        let model = TodayViewModel(service: service) { TestFixtures.now }
        await model.loadIfNeeded()
        return model
    }

    /// Offline on Monday, the saved "current" week is last week's: today's meals are in next week's.
    @Test func mealsComeFromNextWeekOnceTheSavedWeekIsOver() async throws {
        let service = FakeTodayService()
        try loadFullData(into: service)
        let saved = try TestTrainFixtures.mealPlan()
        let lastWeek = MealPlan(
            id: "meal-plan-0",
            userId: saved.userId,
            weekStart: "2026-12-14",
            status: .active,
            days: [MealPlanDay(date: "2026-12-14", meals: saved.days[0].meals)]
        )
        service.mealPlanStream = TestFixtures.stream([.content(lastWeek, isStale: true)])
        service.nextMealPlanStream = TestFixtures.stream([.content(saved, isStale: true)])
        let model = await loadedModel(service)
        guard case .content(let content, _) = model.state else {
            Issue.record("Expected content state")
            return
        }
        #expect(content.fuel?.meals.count == 2)
        #expect(content.fuel?.meals.first?.title == "Overnight oats with berries")
    }

    @Test func startsInLoadingState() {
        let model = TodayViewModel(service: FakeTodayService()) { TestFixtures.now }
        #expect(model.state == .loading)
    }

    @Test func contentShowsReadinessAndWorkout() async throws {
        let service = FakeTodayService()
        try loadFullData(into: service)
        let model = await loadedModel(service)
        guard case .content(let content, let isStale) = model.state else {
            Issue.record("Expected content state")
            return
        }
        #expect(!isStale)
        #expect(content.dateText == "21/12/2026")
        #expect(content.eyebrowDate == "Monday 21/12/2026")
        #expect(content.initials == "AT")
        #expect(content.statement == "Hard day. Eat for it.")
        #expect(content.heroEnergy == .fuel)
        #expect(content.heroStats.map(\.title) == ["Sleep", "HRV"])
        #expect(content.heroStats.last?.value.hasSuffix(" ms") == true)
        guard case .scored(let score, let drivers) = content.readiness else {
            Issue.record("Expected scored readiness")
            return
        }
        #expect(score == 78)
        #expect(drivers.map(\.title) == ["HRV", "Resting heart rate", "Sleep", "Recent load"])
        #expect(drivers.first?.detail == "62 ms")
        #expect(drivers.first?.contributionText == "+15")
        #expect(drivers.last?.contributionText == "-5")
        #expect(content.workout?.title == "Threshold intervals")
        #expect(content.workout?.subtitle == "Run · 50 min · Threshold")
        #expect(content.workout?.statusLabel == "Planned")
        #expect(content.workout?.canMarkDone == true)
        #expect(content.workout?.canSkip == true)
    }

    @Test func contentShowsFuelProposalsAndSync() async throws {
        let service = FakeTodayService()
        try loadFullData(into: service)
        let model = await loadedModel(service)
        guard case .content(let content, _) = model.state else {
            Issue.record("Expected content state")
            return
        }
        #expect(content.fuel?.targets?.dayTypeLabel == "Hard day targets")
        #expect(content.fuel?.targets?.energyText == "11,500 kJ")
        #expect(content.fuel?.targets?.proteinG == 135)
        #expect(content.fuel?.targets?.fibreText == "35 g fibre")
        #expect(content.fuel?.targets?.fluidText == "3000 ml fluid")
        #expect(content.fuel?.meals.map(\.title) == ["Overnight oats with berries", "Overnight oats with berries"])
        #expect(content.fuel?.meals.first?.slotLabel == "Breakfast")
        #expect(content.fuel?.meals.first?.detailText == "1 serving · 1,850 kJ")
        #expect(content.pendingProposalCount == 1)
        #expect(
            content.pendingProposalMessage
                == "A four-week threshold block with a cutback week. Review it in Train."
        )
        #expect(content.syncText == "Last synced 21/12/2026 at 6:00 pm")
    }

    @Test func refreshingSavedDataClaimsNoFailure() async throws {
        let service = FakeTodayService()
        try loadFullData(into: service, isStale: true)
        let model = await loadedModel(service)
        #expect(model.refreshFailure == nil)
    }

    @Test func failedRefreshKeepsSavedPlanAndSaysWhyUntilItLoads() async throws {
        let service = FakeTodayService()
        try loadFullData(into: service)
        let plan = try TestFixtures.plan()
        let failure = LoadError.api(APIError(code: .internalError, message: "Broke"))
        service.planStream = TestFixtures.stream([.content(plan, isStale: true), .refreshFailed(failure)])
        let model = await loadedModel(service)
        guard case .content(let content, _) = model.state else {
            Issue.record("Expected content")
            return
        }
        #expect(content.workout?.plannedWorkoutId != nil)
        #expect(model.refreshFailure == failure)
        try loadFullData(into: service)
        await model.reload()
        #expect(model.refreshFailure == nil)
    }

    @Test func planThatNoLongerExistsGoes() async throws {
        let service = FakeTodayService()
        let plan = try TestFixtures.plan()
        service.planStream = TestFixtures.stream([
            .content(plan, isStale: true),
            .error(.api(APIError(code: .notFound, message: "No plan")))
        ])
        let model = await loadedModel(service)
        #expect(model.state == .empty)
        #expect(model.refreshFailure == nil)
    }

    @Test func staleCacheStillShowsContent() async throws {
        let service = FakeTodayService()
        try loadFullData(into: service, isStale: true)
        let model = await loadedModel(service)
        guard case .content(_, let isStale) = model.state else {
            Issue.record("Expected stale content")
            return
        }
        #expect(isStale)
    }

    @Test func insufficientReadinessNamesMissingFields() async throws {
        let service = FakeTodayService()
        let daily = try TestFixtures.daily(
            sleepS: "null",
            hrvMs: "null",
            readiness: "{\"status\": \"insufficient_data\"}"
        )
        service.dailyStream = TestFixtures.stream([.content(daily, isStale: false)])
        let model = await loadedModel(service)
        guard case .content(let content, _) = model.state else {
            Issue.record("Expected content state")
            return
        }
        #expect(content.readiness == .insufficientData(missing: ["Sleep", "HRV"]))
        #expect(content.readiness.missingMessage == "Still missing: Sleep, HRV.")
        #expect(content.heroStats.isEmpty)
        #expect(content.workout == nil)
        #expect(content.fuel == nil)
        #expect(content.syncText == "Not synced yet")
    }

    @Test func insufficientReadinessWithAllFieldsAsksForHistory() async throws {
        let service = FakeTodayService()
        let daily = try TestFixtures.daily(readiness: "{\"status\": \"insufficient_data\"}")
        service.dailyStream = TestFixtures.stream([.content(daily, isStale: false)])
        let model = await loadedModel(service)
        guard case .content(let content, _) = model.state else {
            Issue.record("Expected content state")
            return
        }
        #expect(content.readiness.missingMessage.contains("Not enough history yet"))
    }

    @Test func donePlannedWorkoutShowsMatchedCompletedWorkout() async throws {
        let service = FakeTodayService()
        let plan = try TestFixtures.plan(status: "done", completedWorkoutId: "workout-1")
        service.planStream = TestFixtures.stream([.content(plan, isStale: false)])
        let workout = try TestFixtures.workout()
        let page = WorkoutListResponse(items: [workout], nextCursor: nil)
        service.workoutsStream = TestFixtures.stream([.content(page, isStale: false)])
        let model = await loadedModel(service)
        guard case .content(let content, _) = model.state else {
            Issue.record("Expected content state")
            return
        }
        #expect(content.workout?.title == "Threshold intervals")
        #expect(content.workout?.subtitle == "Completed: Run · 10.00 km · 52m")
        #expect(content.workout?.statusLabel == "Done")
        #expect(content.workout?.sourceAttribution == "Garmin Connect · Forerunner 265")
        #expect(content.workout?.kindText == "Run · 10.0 km")
        #expect(content.workout?.canMarkDone == false)
        #expect(content.workout?.canSkip == false)
    }

    @Test func completedWorkoutWithoutPlanShowsOnToday() async throws {
        let service = FakeTodayService()
        let workout = try TestFixtures.workout()
        let page = WorkoutListResponse(items: [workout], nextCursor: nil)
        service.workoutsStream = TestFixtures.stream([.content(page, isStale: false)])
        let model = await loadedModel(service)
        guard case .content(let content, _) = model.state else {
            Issue.record("Expected content state")
            return
        }
        #expect(content.workout?.title == "Run workout")
        #expect(content.workout?.subtitle == "Run · 10.00 km · 52m")
        #expect(content.workout?.statusLabel == "Completed")
        #expect(content.workout?.sourceAttribution == "Garmin Connect · Forerunner 265")
    }

    @Test func emptyWhenEveryAreaIsEmpty() async {
        let model = await loadedModel(FakeTodayService())
        #expect(model.state == .empty)
    }

    @Test func offlineErrorWhenEveryAreaIsEmptyOffline() async {
        let service = FakeTodayService()
        service.dailyStream = TestFixtures.stream([.error(.offline)])
        let model = await loadedModel(service)
        #expect(model.state == .error(.offline))
    }

    @Test func apiErrorWhenEveryAreaFails() async {
        let service = FakeTodayService()
        let error = APIError(code: .internalError, message: "Server is unavailable")
        service.dailyStream = TestFixtures.stream([.error(.api(error))])
        let model = await loadedModel(service)
        #expect(model.state == .error(.api(error)))
    }

    @Test func markDoneAppliesOptimisticallyAfterSuccess() async throws {
        let service = FakeTodayService()
        try loadFullData(into: service)
        let updated = try TestFixtures.plan(status: "done").weeks[0].days[0]
        service.updateResult = .success(updated)
        let model = await loadedModel(service)
        await model.markDone()
        #expect(service.updateCalls == [
            TodayUpdateCall(
                planId: "plan-1",
                workoutId: "planned-1",
                body: UpdatePlannedWorkoutBody(status: .done)
            )
        ])
        guard case .content(let content, _) = model.state else {
            Issue.record("Expected content state")
            return
        }
        #expect(content.workout?.statusLabel == "Done")
        #expect(content.workout?.canMarkDone == false)
        #expect(content.workout?.canSkip == false)
        #expect(model.actionError == nil)
        #expect(model.actionNotice == nil)
    }

    @Test func skipOfflineQueuesAndUpdatesOptimistically() async throws {
        let service = FakeTodayService()
        try loadFullData(into: service)
        service.updateResult = .offline
        let model = await loadedModel(service)
        await model.skip()
        #expect(service.updateCalls.first?.body == UpdatePlannedWorkoutBody(status: .skipped))
        guard case .content(let content, _) = model.state else {
            Issue.record("Expected content state")
            return
        }
        #expect(content.workout?.statusLabel == "Skipped")
        #expect(model.actionNotice?.contains("sync") == true)
        #expect(model.actionError == nil)
    }

    @Test func failedUpdateLeavesWorkoutPlannedAndShowsError() async throws {
        let service = FakeTodayService()
        try loadFullData(into: service)
        service.updateResult = .failure(APIError(code: .internalError, message: "Could not save"))
        let model = await loadedModel(service)
        await model.markDone()
        guard case .content(let content, _) = model.state else {
            Issue.record("Expected content state")
            return
        }
        #expect(content.workout?.statusLabel == "Planned")
        #expect(model.actionError == "Could not update the workout: Could not save")
        #expect(model.actionNotice == nil)
    }
}
