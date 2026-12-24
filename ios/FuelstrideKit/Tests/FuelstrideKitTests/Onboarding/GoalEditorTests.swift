import Foundation
import Testing
@testable import FuelstrideKit

@MainActor
@Suite struct GoalEditorTests {
    private func goal(
        kind: GoalKind = .event,
        sport: Sport? = .run,
        targetDate: String? = "2027-04-18",
        targetValue: Double? = nil,
        minutes: [Int] = [45, 0, 45, 0, 45, 0, 0]
    ) -> Goal {
        Goal(
            id: "01936c8e-1c2a-7000-8000-000000000002",
            userId: "01936c8e-1c2a-7000-8000-000000000001",
            kind: kind,
            title: "Auckland Half Marathon",
            sport: sport,
            targetDate: targetDate,
            targetValue: targetValue,
            availability: GoalAvailability(daysPerWeek: 3, minutesPerDay: minutes),
            constraints: ["No running on Mondays"],
            status: .active
        )
    }

    private func stream(
        _ updates: [Loadable<GoalCurrentResponse>]
    ) -> @Sendable () -> AsyncStream<Loadable<GoalCurrentResponse>> {
        {
            AsyncStream { continuation in
                updates.forEach { continuation.yield($0) }
                continuation.finish()
            }
        }
    }

    private func editor(
        _ goals: StubGoalService,
        _ updates: [Loadable<GoalCurrentResponse>]
    ) -> GoalEditorViewModel {
        // The trailing closure would bind to `onSaved`.
        // swiftlint:disable:next trailing_closure
        GoalEditorViewModel(goals: goals, current: stream(updates), now: { testNow() })
    }

    private func loaded(_ goal: Goal?) -> [Loadable<GoalCurrentResponse>] {
        [.content(GoalCurrentResponse(goal: goal), isStale: false)]
    }

    @Test func savingUnchangedSendsNothing() async {
        let goals = StubGoalService()
        let saved = goal(minutes: [45, 0, 60, 0, 90, 0, 0])
        let model = editor(goals, loaded(saved))
        await model.load()
        #expect(model.form.availabilityNote?.contains("Wed 60 min") == true)
        await model.save()
        #expect(model.phase == .saved(saved))
        #expect(await goals.updateCalls.isEmpty)
        #expect(await goals.createBodies.isEmpty)
    }

    @Test func onlyWhatChangedIsSent() async throws {
        let goals = StubGoalService(updateResult: .success(goal()))
        let model = editor(goals, loaded(goal(minutes: [45, 0, 60, 0, 90, 0, 0])))
        await model.load()
        model.form.title = "Rotorua Marathon"
        await model.save()
        let body = try #require(await goals.updateCalls.first).body
        #expect(body == GoalUpdateBody(title: "Rotorua Marathon"))
    }

    @Test func aRemovedDateAndSportAreCleared() async throws {
        let goals = StubGoalService(updateResult: .success(goal()))
        let model = editor(goals, loaded(goal()))
        await model.load()
        model.form.usesTargetDate = false
        model.form.sport = nil
        await model.save()
        let body = try #require(await goals.updateCalls.first).body
        #expect(body == GoalUpdateBody(clear: [.sport, .targetDate]))
    }

    @Test func aTargetWeightIsShownKeptAndRemovable() async throws {
        let goals = StubGoalService(updateResult: .success(goal()))
        let model = editor(goals, loaded(goal(kind: .weight, targetValue: 68)))
        await model.load()
        #expect(model.form.targetWeightText == "68 kg")
        model.form.kind = .event
        #expect(model.form.targetWeightText == nil)
        #expect(model.form.makeChanges() == GoalUpdateBody(kind: .event))
        model.form.kind = .weight
        model.form.keepsTargetValue = false
        await model.save()
        let body = try #require(await goals.updateCalls.first).body
        #expect(body == GoalUpdateBody(clear: [.targetValue]))
    }

    @Test func aPassedDateAlreadySavedDoesNotBlockOtherChanges() async {
        let goals = StubGoalService(updateResult: .success(goal()))
        let model = editor(goals, loaded(goal(targetDate: "2020-01-01")))
        await model.load()
        model.form.title = "Rotorua Marathon"
        await model.save()
        #expect(model.form.targetDateError == nil)
        #expect(await goals.updateCalls.count == 1)
    }

    @Test func withNoGoalOneIsAdded() async {
        let goals = StubGoalService(createResult: .success(goal()))
        await goals.setCurrent(.success(GoalCurrentResponse(goal: nil)))
        let model = editor(goals, loaded(nil))
        await model.load()
        #expect(model.phase == .form(isAdding: true))
        model.form.title = "Auckland Half Marathon"
        await model.save()
        #expect(await goals.createBodies.count == 1)
        #expect(model.phase == .saved(goal()))
    }

    @Test func addingChangesAGoalMadeMeanwhileInsteadOfMakingASecond() async {
        let goals = StubGoalService(updateResult: .success(goal()))
        await goals.setCurrent(.success(GoalCurrentResponse(goal: goal())))
        let model = editor(goals, loaded(nil))
        await model.load()
        model.form.title = "Auckland Half Marathon"
        await model.save()
        #expect(await goals.createBodies.isEmpty)
        #expect(await goals.updateCalls.count == 1)
    }

    @Test func offlineShowsTheSavedGoalAndCannotChangeIt() async {
        let goals = StubGoalService()
        let model = editor(goals, [
            .content(GoalCurrentResponse(goal: goal()), isStale: true),
            .refreshFailed(.offline)
        ])
        await model.load()
        #expect(model.phase == .form(isAdding: false))
        #expect(model.form.title == "Auckland Half Marathon")
        #expect(model.blocked == .offline)
        #expect(!model.canSave)
        model.form.title = "Another"
        await model.save()
        #expect(await goals.updateCalls.isEmpty)
    }

    @Test func aFailedSaveKeepsTheForm() async {
        let goals = StubGoalService(updateResult: .offline)
        let model = editor(goals, loaded(goal()))
        await model.load()
        model.form.title = "Rotorua Marathon"
        await model.save()
        #expect(model.phase == .form(isAdding: false))
        #expect(model.form.error == .offline)
    }
}
