import Foundation
import FuelstrideKit
import Testing
@testable import Fuelstride

@MainActor
@Suite struct TrainViewModelTests {
    private func loadFullData(into service: FakeTrainService, isStale: Bool = false) throws {
        let plan = try TestFixtures.plan()
        service.planStream = TestFixtures.stream([.loading, .content(plan, isStale: isStale)])
        let workout = try TestFixtures.workout()
        service.workoutsStream = TestFixtures.stream([
            .loading,
            .content(WorkoutListResponse(items: [workout], nextCursor: nil), isStale: isStale)
        ])
        service.insightsStream = TestFixtures.stream([
            .loading,
            .content(try TestTrainFixtures.insights(), isStale: isStale)
        ])
        let proposal = try TestFixtures.proposal()
        service.proposalsStream = TestFixtures.stream([
            .loading,
            .content(TestFixtures.proposalsPage([proposal]), isStale: isStale)
        ])
        let series = try TestFixtures.dailySeries(days: [
            (date: "2026-12-20", load: 100),
            (date: "2026-12-21", load: 200)
        ])
        service.dailyStream = TestFixtures.stream([.loading, .content(series, isStale: isStale)])
        service.fitnessStream = TestFixtures.stream([
            .loading,
            .content(try TestTrainFixtures.fitness(), isStale: isStale)
        ])
    }

    @Test func aTrendThatCannotLoadSaysSo() async throws {
        let service = FakeTrainService()
        try loadFullData(into: service)
        service.dailyStream = TestFixtures.stream([.error(.offline)])
        service.fitnessStream = TestFixtures.stream([.error(.offline)])
        let model = await loadedModel(service)
        guard case .content(let content, _) = model.state else {
            Issue.record("Expected content state")
            return
        }
        #expect(content.trends.daysUnavailable)
        #expect(content.trends.fitnessPoints.isEmpty)
        #expect(content.trends.fitnessMessage == TrainViewModel.trendUnavailable)
    }

    private func loadedModel(_ service: FakeTrainService) async -> TrainViewModel {
        let model = TrainViewModel(service: service) { TestFixtures.now }
        await model.loadIfNeeded()
        return model
    }

    @Test func weeklyVolumeLeavesOutTheWeekCutOffByPaging() async throws {
        let service = FakeTrainService()
        try loadFullData(into: service)
        let workout = try TestFixtures.workout()
        service.workoutsStream = TestFixtures.stream([
            .content(WorkoutListResponse(items: [workout], nextCursor: "older"), isStale: false)
        ])
        let model = await loadedModel(service)
        guard case .content(let content, _) = model.state else {
            Issue.record("Expected content state")
            return
        }
        #expect(content.trends.volumePoints.isEmpty)
    }

    @Test func sleepIsShownToTheMinute() {
        #expect(TrainingFormat.sleepText(seconds: 27_685) == "7h 41m")
    }

    @Test func startsInLoadingState() {
        let model = TrainViewModel(service: FakeTrainService()) { TestFixtures.now }
        #expect(model.state == .loading)
    }

    @Test func contentShowsPlanAndSelectedDay() async throws {
        let service = FakeTrainService()
        try loadFullData(into: service)
        let model = await loadedModel(service)
        guard case .content(let content, let isStale) = model.state else {
            Issue.record("Expected content state")
            return
        }
        #expect(!isStale)
        #expect(content.today == "2026-12-21")
        #expect(content.selectedDate == "2026-12-21")
        #expect(content.selectedDateText == "21/12/2026")
        #expect(content.weekDays.count == 7)
        #expect(content.weekDays.first?.weekday == "Mon")
        #expect(content.weekDays.first?.isToday == true)
        #expect(content.weekDays.first?.marker == .planned)
        #expect(content.selectedPlanned.count == 1)
        #expect(content.selectedPlanned.first?.title == "Threshold intervals")
        #expect(content.selectedPlanned.first?.detail == "Run · 50 min · Threshold")
        #expect(content.selectedDayMessage == nil)
        #expect(content.hasPlan)
        #expect(content.planWeeks.first?.title == "Week 1 · Base building")
        #expect(content.planWeeks.first?.loadText == "Planned load 320")
        #expect(content.pendingProposalCount == 1)
        #expect(content.generateButtonTitle == "Regenerate plan")
        #expect(service.proposalQueries.first?.kind == .trainingPlan)
        #expect(service.proposalQueries.first?.status == .pending)
    }

    @Test func contentShowsHistoryAttributionAndTrends() async throws {
        let service = FakeTrainService()
        try loadFullData(into: service)
        let model = await loadedModel(service)
        guard case .content(let content, _) = model.state else {
            Issue.record("Expected content state")
            return
        }
        #expect(content.history.count == 1)
        #expect(content.history.first?.title == "Run · 10.00 km")
        #expect(content.history.first?.detail == "21/12/2026 · 52m · avg 152 bpm")
        #expect(content.history.first?.sourceAttribution == "Garmin Connect · Forerunner 265")
        #expect(content.historyMessage == nil)
        #expect(content.trends.loadPoints.count == 1)
        #expect(content.trends.loadPoints.first?.label == "14/12/2026")
        #expect(content.trends.loadPoints.first?.value == 320)
        #expect(content.trends.averageWeeklyLoadText == "Average weekly load 310")
        #expect(content.trends.volumeUnit == "km")
        #expect(content.trends.volumePoints.count == 1)
        #expect(content.trends.volumePoints.first?.label == "21/12/2026")
        #expect(content.trends.volumePoints.first?.value == 10)
        #expect(content.trends.fatiguePoints.count == 2)
        #expect(content.trends.fitnessPoints.count == 2)
        #expect(content.trends.fatiguePoints.first?.label == "20/12/2026")
        let firstFatigue = try #require(content.trends.fatiguePoints.first?.value)
        let firstFitness = try #require(content.trends.fitnessPoints.first?.value)
        #expect(abs(firstFatigue - 13.316) < 0.01)
        #expect(abs(firstFitness - 2.352) < 0.01)
        #expect(content.trends.formText == "Form −23: fitness minus fatigue.")
        #expect(content.trends.days.count == 2)
    }

    @Test func failedRefreshKeepsSavedPlanAndSaysWhyUntilItLoads() async throws {
        let service = FakeTrainService()
        let plan = try TestFixtures.plan()
        service.planStream = TestFixtures.stream([.content(plan, isStale: true), .refreshFailed(.offline)])
        let model = await loadedModel(service)
        guard case .content(let content, _) = model.state else {
            Issue.record("Expected content state")
            return
        }
        #expect(content.hasPlan)
        #expect(model.refreshFailure == .offline)
        service.planStream = TestFixtures.stream([.content(plan, isStale: false)])
        await model.reload()
        #expect(model.refreshFailure == nil)
    }

    @Test func planThatNoLongerExistsGoes() async throws {
        let service = FakeTrainService()
        let plan = try TestFixtures.plan()
        service.planStream = TestFixtures.stream([
            .content(plan, isStale: true),
            .error(.api(APIError(code: .notFound, message: "No plan")))
        ])
        let model = await loadedModel(service)
        #expect(model.state == .empty)
        #expect(model.refreshFailure == nil)
    }

    @Test func staleCacheKeepsContent() async throws {
        let service = FakeTrainService()
        try loadFullData(into: service, isStale: true)
        let model = await loadedModel(service)
        guard case .content(_, let isStale) = model.state else {
            Issue.record("Expected content state")
            return
        }
        #expect(isStale)
    }

    @Test func workoutOnAnotherDayLeavesRestDayAndSelectionMoves() async throws {
        let service = FakeTrainService()
        let plan = try TestFixtures.plan(workoutDate: "2026-12-22")
        service.planStream = TestFixtures.stream([.content(plan, isStale: false)])
        let model = await loadedModel(service)
        guard case .content(let content, _) = model.state else {
            Issue.record("Expected content state")
            return
        }
        #expect(content.selectedPlanned.isEmpty)
        #expect(content.selectedDayMessage == "Rest day — no session planned.")
        #expect(content.weekDays.first?.marker == .rest)
        #expect(content.weekDays[1].marker == .planned)
        model.selectDay("2026-12-22")
        guard case .content(let selected, _) = model.state else {
            Issue.record("Expected content state after selecting a day")
            return
        }
        #expect(selected.selectedDate == "2026-12-22")
        #expect(selected.selectedDateText == "22/12/2026")
        #expect(selected.selectedPlanned.count == 1)
        #expect(selected.selectedDayMessage == nil)
    }

    @Test func noPlanWithHistoryOffersGenerate() async throws {
        let service = FakeTrainService()
        let workout = try TestFixtures.workout()
        service.workoutsStream = TestFixtures.stream([
            .content(WorkoutListResponse(items: [workout], nextCursor: nil), isStale: false)
        ])
        let model = await loadedModel(service)
        guard case .content(let content, _) = model.state else {
            Issue.record("Expected content state")
            return
        }
        #expect(!content.hasPlan)
        #expect(content.generateButtonTitle == "Generate a plan")
        #expect(content.planWeeks.isEmpty)
        #expect(content.selectedDayMessage == "No plan yet. Generate one to see your week.")
        #expect(content.history.count == 1)
        #expect(content.pendingProposal == nil)
    }

    @Test func historyWithoutPlanOrWorkoutsIsEmpty() async throws {
        let service = FakeTrainService()
        let plan = try TestFixtures.plan()
        service.planStream = TestFixtures.stream([.content(plan, isStale: false)])
        let model = await loadedModel(service)
        guard case .content(let content, _) = model.state else {
            Issue.record("Expected content state")
            return
        }
        #expect(content.history.isEmpty)
        #expect(content.historyMessage == "No completed workouts yet.")
        #expect(content.trends.fatiguePoints.isEmpty)
        #expect(content.trends.volumePoints.isEmpty)
        #expect(content.trends.averageWeeklyLoadText == nil)
    }

    @Test func emptyWhenEveryAreaIsEmpty() async {
        let model = await loadedModel(FakeTrainService())
        #expect(model.state == .empty)
    }

    @Test func offlineErrorWhenEveryAreaIsEmptyOffline() async {
        let service = FakeTrainService()
        service.workoutsStream = TestFixtures.stream([.error(.offline)])
        let model = await loadedModel(service)
        #expect(model.state == .error(.offline))
    }

    @Test func apiErrorWhenEveryAreaFails() async {
        let service = FakeTrainService()
        let error = APIError(code: .internalError, message: "Server is unavailable")
        service.planStream = TestFixtures.stream([.error(.api(error))])
        let model = await loadedModel(service)
        #expect(model.state == .error(.api(error)))
    }
}
