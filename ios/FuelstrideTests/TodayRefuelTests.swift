import Foundation
import SwiftUI
import Testing
@testable import FuelstrideKit
@testable import Fuelstride

/// Today after a workout: what counts as done, and the refuel card that follows it.
@MainActor
@Suite struct TodayRefuelTests {
    /// The run ended half an hour ago, at 7:30 am.
    private func makeGuidance(amounts: Bool = true) throws -> RefuelGuidance {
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

    private func makeService(refuel: RefuelGuidance? = nil) throws -> FakeTodayService {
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

    private func shown(_ model: TodayViewModel) throws -> TodayContent {
        guard case .content(let content, _) = model.state else {
            Issue.record("Expected content state")
            throw LoadError.offline
        }
        return content
    }

    /// The card never grows past the width it is given, which would cut its words off at the edge.
    @Test(arguments: PreviewMode.allCases, [CGFloat(280), 350])
    func theCardKeepsToItsWidth(mode: PreviewMode, width: CGFloat) throws {
        for content in [TodayPreviewData.refuel, TodayPreviewData.refuelShort, TodayPreviewData.refuelLight] {
            let card = TodayRefuelCard(card: try #require(content.refuel), onEaten: {}, onOpenTab: { _ in })
                .fuelstrideScheme(mode.scheme)
                .dynamicTypeSize(mode.dynamicTypeSize)
                .designFrozen()
            let size = UIHostingController(rootView: card).sizeThatFits(in: CGSize(width: width, height: 10_000))
            #expect(size.width <= width + 0.5, "\(content.statement) is \(size.width) wide")
        }
    }

    @Test func aFinishedWorkoutWithoutAPlanIsDone() async throws {
        let content = try shown(await load(makeService()))
        #expect(content.isDone)
        #expect(content.workout?.isDone == true)
        #expect(content.statement == "Done. Recover well.")
        #expect(content.refuel == nil)
    }

    @Test func aSessionStillToComeMeansTheDayIsNotDone() async throws {
        let service = try makeService()
        service.planStream = TestFixtures.stream([.content(try TestFixtures.plan(), isStale: false)])
        #expect(try !shown(await load(service)).isDone)
    }

    @Test func theCardFollowsAWorkoutOnTheStrideHero() async throws {
        let content = try shown(await load(makeService(refuel: makeGuidance())))
        #expect(content.statement == "Done. Refuel.")
        #expect(content.heroEnergy == .stride)
        #expect(content.refuel?.eyebrow == "Eat by 9:30 am")
        #expect(content.refuel?.amounts?.carbsG == 75)
        #expect(content.refuel?.step == .askCoach)
    }

    @Test func aLightSessionLeavesItToTheNextMeal() async throws {
        let content = try shown(await load(makeService(refuel: makeGuidance(amounts: false))))
        #expect(content.statement == "Done. Eat as usual.")
        #expect(content.refuel?.amounts == nil)
    }

    @Test func theCardStepsDownWhenThePersonHasEaten() async throws {
        let marks = FakeRefuelMarks()
        let model = await load(try makeService(refuel: makeGuidance()), marks: marks)
        model.markRefuelEaten()
        #expect(try shown(model).refuel == nil)
        #expect(try shown(model).statement == "Done. Recover well.")
        #expect(marks.eatenAt() == TestFixtures.now)
    }

    @Test func theCardStepsDownByItselfWhenItsWindowPasses() async throws {
        let guidance = try makeGuidance()
        let end = try #require(Formatters.parseISODateTime(guidance.eatBy))
        var now = end.addingTimeInterval(-0.05)
        let model = await load(try makeService(refuel: guidance)) { now }
        let card = try shown(model).refuel
        #expect(card != nil)
        now = end
        await model.stepDownRefuel(after: card)
        #expect(try shown(model).refuel == nil)
    }

    @Test func aSyncDuringTheFirstReadIsReadAfterIt() async throws {
        let service = try makeService()
        let (daily, feed) = AsyncStream.makeStream(of: Loadable<DailyResponse>.self)
        service.dailyStream = daily
        let model = TodayViewModel(service: service, refuelMarks: FakeRefuelMarks()) { TestFixtures.now }
        let loading = Task { await model.loadIfNeeded() }
        while model.activeStreams != 1 { await Task.yield() }

        await model.trainingUploaded()
        service.refuelStream = TestFixtures.stream([.content(try makeGuidance(), isStale: false)])
        service.dailyStream = TestFixtures.stream([.empty])
        feed.finish()
        await loading.value
        for _ in 0..<200 where model.refuelGuidance == nil {
            try await Task.sleep(for: .milliseconds(10))
        }
        #expect(try shown(model).statement == "Done. Refuel.")
    }

    @Test func aHealthSyncBringsTheCardWithoutLoadingAgain() async throws {
        let service = FakeTodayService()
        service.planStream = TestFixtures.stream([
            .content(try TestFixtures.plan(status: "skipped"), isStale: false)
        ])
        let model = await load(service)
        #expect(try shown(model).refuel == nil)

        let page = WorkoutListResponse(items: [try TestFixtures.workout()], nextCursor: nil)
        // Saved data is skipped, so the offline notice does not flash on every return to the app.
        service.workoutsStream = TestFixtures.stream([
            .content(WorkoutListResponse(items: [], nextCursor: nil), isStale: true),
            .content(page, isStale: false)
        ])
        service.refuelStream = TestFixtures.stream([.content(try makeGuidance(), isStale: false)])
        service.planStream = TestFixtures.stream([.error(.offline)])
        await model.refreshTraining()
        #expect(try shown(model).isDone)
        #expect(try shown(model).statement == "Done. Refuel.")
    }
}
