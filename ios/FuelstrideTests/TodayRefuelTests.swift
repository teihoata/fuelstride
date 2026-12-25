import Foundation
import Testing
@testable import FuelstrideKit
@testable import Fuelstride

/// Today after a workout: what counts as done, and the refuel card that follows it.
@MainActor
@Suite struct TodayRefuelTests {
    /// The run ended half an hour ago, at 7:30 am.
    private func guidance(amounts: Bool = true) throws -> RefuelGuidance {
        try TestFixtures.decode(RefuelGuidance.self, from: """
        {
          "workoutId": "workout-1",
          "sport": "run",
          "durationMin": 52,
          "effort": "hard",
          "finishedAt": "2026-12-20T18:30:00Z",
          "eatBy": "2026-12-20T20:30:00Z",
          \(amounts ? #""amounts": { "carbsG": 75, "proteinG": 20, "fluidMl": 600 },"# : "")
          "weightKnown": true,
          "anotherSessionToday": false,
          "nextMealCovers": false
        }
        """)
    }

    private func service(refuel: RefuelGuidance? = nil) throws -> FakeTodayService {
        let service = FakeTodayService()
        let page = WorkoutListResponse(items: [try TestFixtures.workout()], nextCursor: nil)
        service.workoutsStream = TestFixtures.stream([.content(page, isStale: false)])
        if let refuel {
            service.refuelStream = TestFixtures.stream([.content(refuel, isStale: false)])
        }
        return service
    }

    private func load(
        _ service: FakeTodayService,
        marks: FakeRefuelMarks = FakeRefuelMarks(),
        now: @escaping () -> Date = { TestFixtures.now }
    ) async -> TodayViewModel {
        let model = TodayViewModel(service: service, refuelMarks: marks, now: now)
        await model.loadIfNeeded()
        return model
    }

    private func content(_ model: TodayViewModel) throws -> TodayContent {
        guard case .content(let content, _) = model.state else {
            Issue.record("Expected content state")
            throw LoadError.offline
        }
        return content
    }

    @Test func aFinishedWorkoutWithoutAPlanIsDone() async throws {
        let content = try content(await load(service()))
        #expect(content.isDone)
        #expect(content.workout?.isDone == true)
        #expect(content.statement == "Done. Recover well.")
        #expect(content.refuel == nil)
    }

    @Test func aSessionStillToComeMeansTheDayIsNotDone() async throws {
        let service = try service()
        service.planStream = TestFixtures.stream([.content(try TestFixtures.plan(), isStale: false)])
        #expect(try !content(await load(service)).isDone)
    }

    @Test func theCardFollowsAWorkoutOnTheStrideHero() async throws {
        let content = try content(await load(service(refuel: guidance())))
        #expect(content.statement == "Done. Refuel.")
        #expect(content.heroEnergy == .stride)
        #expect(content.refuel?.eyebrow == "Eat by 9:30 am")
        #expect(content.refuel?.amounts?.carbsG == 75)
        #expect(content.refuel?.step == .askCoach)
    }

    @Test func aLightSessionLeavesItToTheNextMeal() async throws {
        let content = try content(await load(service(refuel: guidance(amounts: false))))
        #expect(content.statement == "Done. Eat as usual.")
        #expect(content.refuel?.amounts == nil)
    }

    @Test func theCardStepsDownWhenThePersonHasEaten() async throws {
        let marks = FakeRefuelMarks()
        let model = await load(try service(refuel: guidance()), marks: marks)
        model.markRefuelEaten()
        #expect(try content(model).refuel == nil)
        #expect(try content(model).statement == "Done. Recover well.")
        #expect(marks.eatenAt() == TestFixtures.now)
    }

    @Test func theCardStepsDownByItselfWhenItsWindowPasses() async throws {
        let guidance = try guidance()
        let end = try #require(Formatters.parseISODateTime(guidance.eatBy))
        var now = end.addingTimeInterval(-0.05)
        let model = await load(try service(refuel: guidance)) { now }
        let card = try content(model).refuel
        #expect(card != nil)
        now = end
        await model.stepDownRefuel(after: card)
        #expect(try content(model).refuel == nil)
    }

    @Test func aHealthSyncBringsTheCardWithoutLoadingAgain() async throws {
        let service = FakeTodayService()
        service.planStream = TestFixtures.stream([
            .content(try TestFixtures.plan(status: "skipped"), isStale: false)
        ])
        let model = await load(service)
        #expect(try content(model).refuel == nil)

        let page = WorkoutListResponse(items: [try TestFixtures.workout()], nextCursor: nil)
        // Saved data is skipped, so the offline notice does not flash on every return to the app.
        service.workoutsStream = TestFixtures.stream([
            .content(WorkoutListResponse(items: [], nextCursor: nil), isStale: true),
            .content(page, isStale: false)
        ])
        service.refuelStream = TestFixtures.stream([.content(try guidance(), isStale: false)])
        service.planStream = TestFixtures.stream([.error(.offline)])
        await model.refreshTraining()
        #expect(try content(model).isDone)
        #expect(try content(model).statement == "Done. Refuel.")
    }
}
