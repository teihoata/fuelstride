import Foundation
import FuelstrideDesign
import FuelstrideKit
import Testing
@testable import Fuelstride

@MainActor
@Suite struct TrainActionTests {
    private func loaded(result: APIResult<PlannedWorkout>) async throws -> (TrainViewModel, FakeTrainService) {
        let service = FakeTrainService()
        let plan = try TestFixtures.plan()
        service.planStream = TestFixtures.stream([.content(plan, isStale: false)])
        service.updateResult = result
        let model = TrainViewModel(service: service) { TestFixtures.now }
        await model.loadIfNeeded()
        return (model, service)
    }

    private func content(_ model: TrainViewModel) throws -> TrainContent {
        guard case .content(let value, _) = model.state else {
            throw CancellationError()
        }
        return value
    }

    @Test func heroNamesTheWeekAndItsSkyline() async throws {
        let (model, _) = try await loaded(result: .offline)
        let value = try content(model)
        #expect(value.heroStatement == "Week 1. Base.")
        #expect(value.heroEyebrow.hasPrefix("Week 1 of "))
        #expect(value.skyline.count == 7)
        #expect(value.selectedPlanned.first?.durationMinutes == 50)
    }

    @Test func doneOfflineUpdatesTheCardAndPulsesOnce() async throws {
        let (model, service) = try await loaded(result: .offline)
        let id = try #require(try content(model).selectedPlanned.first?.id)
        await model.markDone(id)
        #expect(service.updateCalls.first?.body.status == .done)
        #expect(try content(model).selectedPlanned.first?.status == .done)
        #expect(model.donePulse == 1)
        #expect(model.actionNotice != nil)
    }

    @Test func skipDoesNotPulse() async throws {
        let (model, _) = try await loaded(result: .offline)
        let id = try #require(try content(model).selectedPlanned.first?.id)
        await model.skip(id)
        #expect(try content(model).selectedPlanned.first?.status == .skipped)
        #expect(model.donePulse == 0)
    }

    @Test func aRefusedUpdateLeavesTheSessionPlanned() async throws {
        let failure = APIError(code: .internalError, message: "No.")
        let (model, _) = try await loaded(result: .failure(failure))
        let id = try #require(try content(model).selectedPlanned.first?.id)
        await model.markDone(id)
        #expect(try content(model).selectedPlanned.first?.status == .planned)
        #expect(model.actionError == "Could not update the workout: No.")
    }

    private struct Moving {
        let model: TrainViewModel
        let service: FakeTrainService
        let workout: PlannedWorkout
        let target: String
    }

    /// The first session of the day, ready to move two days on.
    private func moving() async throws -> Moving {
        let (model, service) = try await loaded(result: .offline)
        let id = try #require(try content(model).selectedPlanned.first?.id)
        let workout = try #require(try TestFixtures.plan().weeks.flatMap(\.days).first { $0.id == id })
        let target = TrainingFormat.addDays(2, to: workout.date)
        service.optionsResult = .success(
            PlannedWorkoutMoveOptionsResponse(workoutId: id, date: workout.date, dates: [target])
        )
        let dates = [target, workout.date]
        let answers = try Dictionary(uniqueKeysWithValues: dates.map { ($0, try workout.moved(to: $0)) })
        service.moveResult = { date in answers[date].map { .success($0) } ?? .offline }
        await model.openMove(id)
        return Moving(model: model, service: service, workout: workout, target: target)
    }

    @Test func movingShowsTheSessionOnItsNewDayAndUndoPutsItBack() async throws {
        let setup = try await moving()
        let model = setup.model
        let workout = setup.workout
        let target = setup.target
        let service = setup.service
        #expect(model.movePicker?.phase == .choose(dates: [target], unavailable: nil))

        await model.move(to: target)
        #expect(model.movePicker == nil)
        #expect(try content(model).selectedDate == target)
        #expect(try content(model).selectedPlanned.map(\.id).contains(workout.id))
        #expect(model.moved == TrainMove(workoutId: workout.id, from: workout.date, to: target))

        await model.undoMove()
        #expect(service.moveCalls == [target, workout.date])
        #expect(try content(model).selectedDate == workout.date)
        #expect(model.moved == nil)
    }

    @Test func movingOfflineSaysSoAndLeavesTheSession() async throws {
        let setup = try await moving()
        let model = setup.model
        let workout = setup.workout
        let target = setup.target
        let service = setup.service
        service.moveResult = { _ in .offline }
        await model.move(to: target)
        let day = TrainViewModel.dayText(workout.date)
        #expect(
            model.movePicker?.error == "Couldn't move it: no connection to Fuelstride. It's still on \(day)."
        )
        #expect(try content(model).selectedDate == workout.date)
        #expect(model.moved == nil)
    }

    @Test func aRefusedUndoSaysSoAndStillOffersIt() async throws {
        let setup = try await moving()
        let model = setup.model
        let service = setup.service
        let target = setup.target
        await model.move(to: target)
        service.moveResult = { _ in .failure(APIError(code: .conflict, message: "Not that day.")) }
        await model.undoMove()
        #expect(model.actionError?.hasPrefix("Couldn't undo: Not that day.") == true)
        #expect(model.moved?.to == target)
    }

    @Test func stoppingThePlanShowsNoPlan() async throws {
        let (model, service) = try await loaded(result: .offline)
        let planId = try #require(try content(model).planId)
        await model.stopPlan()
        #expect(service.stopCalls == [planId])
        #expect(model.actionError == nil)
        #expect(model.state == .empty)
    }

    @Test func stoppingOfflineSaysSoAndKeepsThePlan() async throws {
        let (model, service) = try await loaded(result: .offline)
        service.stopResult = .offline
        await model.stopPlan()
        #expect(try content(model).hasPlan)
        #expect(model.actionError == "Couldn't stop the plan: no connection to Fuelstride. Your plan is unchanged.")
    }

    @Test func aRefusedStopKeepsThePlan() async throws {
        let (model, service) = try await loaded(result: .offline)
        service.stopResult = .failure(APIError(code: .internalError, message: "Server trouble"))
        await model.stopPlan()
        #expect(try content(model).hasPlan)
        #expect(model.actionError == "Couldn't stop the plan: Server trouble. Your plan is unchanged.")
    }

    @Test func voiceOverReadsTheHeroTopDown() throws {
        let value = TrainPreviewData.content
        #expect(HeroReadingOrder.eyebrow > HeroReadingOrder.headline)
        #expect(HeroReadingOrder.headline > HeroReadingOrder.chart)
        let summary = HeroReadingOrder.summary(
            eyebrow: value.heroEyebrow,
            statement: value.heroStatement,
            days: value.skyline
        )
        #expect(summary.hasSuffix("Week 3. Build. 6 training days, 1 rest day."))
    }
}

private extension PlannedWorkout {
    /// The same session on another day, built the way the server's answer is read.
    func moved(to date: String) throws -> PlannedWorkout {
        let encoded = try JSONEncoder().encode(self)
        guard var fields = try JSONSerialization.jsonObject(with: encoded) as? [String: Any] else {
            throw CancellationError()
        }
        fields["date"] = date
        let data = try JSONSerialization.data(withJSONObject: fields)
        return try JSONDecoder().decode(PlannedWorkout.self, from: data)
    }
}
