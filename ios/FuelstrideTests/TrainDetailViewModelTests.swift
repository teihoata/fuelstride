import Foundation
import FuelstrideKit
import Testing
@testable import Fuelstride

@MainActor
@Suite struct PlannedWorkoutDetailViewModelTests {
    @Test func startsInLoadingState() {
        let model = PlannedWorkoutDetailViewModel(workoutId: "planned-1", service: FakeTrainService())
        #expect(model.state == .loading)
    }

    @Test func contentShowsPurposeIntensityAndSteps() async throws {
        let service = FakeTrainService()
        let plan = try TestFixtures.plan()
        service.planStream = TestFixtures.stream([.loading, .content(plan, isStale: false)])
        let model = PlannedWorkoutDetailViewModel(workoutId: "planned-1", service: service)
        await model.loadIfNeeded()
        guard case .content(let content) = model.state else {
            Issue.record("Expected content state")
            return
        }
        #expect(content.id == "planned-1")
        #expect(content.title == "Threshold intervals")
        #expect(content.dateText == "21/12/2026")
        #expect(content.summaryText == "Run · 50 min · Threshold")
        #expect(content.purpose == "Build lactate threshold")
        #expect(content.intensityLabel == "Threshold")
        #expect(content.statusLabel == "Planned")
        #expect(content.steps.count == 1)
        #expect(content.steps.first?.title == "Threshold intervals")
        #expect(content.steps.first?.detail == "4 × · 8 min · 1.60 km · Target 4:20-4:30 /km")
    }

    @Test func missingWorkoutIsEmpty() async throws {
        let service = FakeTrainService()
        let plan = try TestFixtures.plan(workoutDate: "2026-12-22")
        service.planStream = TestFixtures.stream([.content(plan, isStale: false)])
        let model = PlannedWorkoutDetailViewModel(workoutId: "missing-id", service: service)
        await model.loadIfNeeded()
        #expect(model.state == .empty)
    }

    @Test func offlineErrorWhenOffline() async {
        let service = FakeTrainService()
        service.planStream = TestFixtures.stream([.error(.offline)])
        let model = PlannedWorkoutDetailViewModel(workoutId: "planned-1", service: service)
        await model.loadIfNeeded()
        #expect(model.state == .error(.offline))
    }

    @Test func apiErrorWhenPlanFails() async {
        let service = FakeTrainService()
        let error = APIError(code: .internalError, message: "Broke")
        service.planStream = TestFixtures.stream([.error(.api(error))])
        let model = PlannedWorkoutDetailViewModel(workoutId: "planned-1", service: service)
        await model.loadIfNeeded()
        #expect(model.state == .error(.api(error)))
    }

    @Test func planThatNoLongerExistsIsEmpty() async {
        let service = FakeTrainService()
        service.planStream = TestFixtures.stream([.error(.api(APIError(code: .notFound, message: "No plan")))])
        let model = PlannedWorkoutDetailViewModel(workoutId: "planned-1", service: service)
        await model.loadIfNeeded()
        #expect(model.state == .empty)
    }
}

@MainActor
@Suite struct WorkoutDetailViewModelTests {
    @Test func startsInLoadingState() {
        let model = WorkoutDetailViewModel(workoutId: "workout-1", service: FakeTrainService())
        #expect(model.state == .loading)
    }

    @Test func contentShowsMetricsAndZones() async throws {
        let service = FakeTrainService()
        let workout = try TestFixtures.workout()
        service.workoutStreams["workout-1"] = [.loading, .content(workout, isStale: false)]
        let model = WorkoutDetailViewModel(workoutId: "workout-1", service: service)
        await model.loadIfNeeded()
        guard case .content(let content) = model.state else {
            Issue.record("Expected content state")
            return
        }
        #expect(content.title == "Run")
        #expect(content.subtitle == "21/12/2026 at 8:00 am")
        #expect(content.sourceAttribution == "Garmin Connect · Forerunner 265")
        #expect(content.durationText == "52m")
        #expect(content.distanceText == "10.00 km")
        #expect(content.averageHeartRateText == "152 bpm")
        #expect(content.maxHeartRateText == "174 bpm")
        #expect(content.averagePowerText == "245 W")
        #expect(content.normalisedPowerText == "252 W")
        #expect(content.cadenceText == "176 spm")
        #expect(content.energyText == "2,600 kJ")
        #expect(content.elevationText == "85 m")
        #expect(content.loadText == "85")
        #expect(content.zoneSeconds == [600, 1200, 900, 300, 0])
        #expect(content.notes == "Felt strong on the hills.")
    }

    @Test func notFoundBecomesEmpty() async {
        let service = FakeTrainService()
        let error = APIError(code: .notFound, message: "No workout")
        service.workoutStreams["workout-1"] = [.error(.api(error))]
        let model = WorkoutDetailViewModel(workoutId: "workout-1", service: service)
        await model.loadIfNeeded()
        #expect(model.state == .empty)
    }

    @Test func emptyStreamIsEmpty() async {
        let service = FakeTrainService()
        service.workoutStreams["workout-1"] = [.empty]
        let model = WorkoutDetailViewModel(workoutId: "workout-1", service: service)
        await model.loadIfNeeded()
        #expect(model.state == .empty)
    }

    @Test func offlineErrorWhenOffline() async {
        let service = FakeTrainService()
        service.workoutStreams["workout-1"] = [.error(.offline)]
        let model = WorkoutDetailViewModel(workoutId: "workout-1", service: service)
        await model.loadIfNeeded()
        #expect(model.state == .error(.offline))
    }

    @Test func apiErrorWhenWorkoutFails() async {
        let service = FakeTrainService()
        let error = APIError(code: .internalError, message: "Server is unavailable")
        service.workoutStreams["workout-1"] = [.error(.api(error))]
        let model = WorkoutDetailViewModel(workoutId: "workout-1", service: service)
        await model.loadIfNeeded()
        #expect(model.state == .error(.api(error)))
    }
}
