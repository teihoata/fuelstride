import Foundation
import Testing
@testable import FuelstrideKit

@Suite struct TodayStatementTests {
    private func text(
        done: Bool = false,
        day: DayType? = .easy,
        readiness: Int? = 70,
        plan: Bool = true,
        refuel: RefuelStage? = nil
    ) -> String {
        TodayStatement.text(for: TodayStatementInput(
            isWorkoutDone: done,
            dayType: day,
            readiness: readiness,
            hasActivePlan: plan,
            refuel: refuel
        ))
    }

    @Test func aDoneWorkoutWinsOverEverything() {
        #expect(text(done: true, day: .rest, readiness: 10, plan: false) == "Done. Recover well.")
    }

    @Test func refuellingWinsWhileItsCardIsShown() {
        #expect(text(done: true, day: .hard, refuel: .amounts) == "Done. Refuel.")
        // A second session is still to come, so the day is not done.
        #expect(text(done: false, day: .hard, refuel: .amounts) == "Done. Refuel.")
        #expect(text(done: true, day: nil, plan: false, refuel: .nextMeal) == "Done. Eat as usual.")
    }

    @Test func anyFinishedWorkoutIsDoneUnlessASessionIsStillToCome() {
        #expect(TodayStatement.isDone(plannedToday: [], hasFinishedWorkout: true))
        #expect(!TodayStatement.isDone(plannedToday: [], hasFinishedWorkout: false))
        #expect(TodayStatement.isDone(plannedToday: [.done], hasFinishedWorkout: false))
        #expect(TodayStatement.isDone(plannedToday: [.skipped], hasFinishedWorkout: true))
        #expect(!TodayStatement.isDone(plannedToday: [.skipped], hasFinishedWorkout: false))
        #expect(!TodayStatement.isDone(plannedToday: [.done, .planned], hasFinishedWorkout: true))
    }

    @Test func theTableInOrder() {
        #expect(text(day: .rest, readiness: 10) == "Rest. You earned it.")
        #expect(text(day: .hard, readiness: 49) == "Hard day planned. Go by feel.")
        #expect(text(day: .hard, readiness: 50) == "Hard day. Eat for it.")
        #expect(text(day: .hard, readiness: nil) == "Hard day. Eat for it.")
        #expect(text(day: .long, readiness: 80) == "Hard day. Eat for it.")
        #expect(text(day: .easy, readiness: 10) == "Easy day. Keep it easy.")
        #expect(text(day: nil, plan: false) == "No plan yet. Build one.")
        #expect(text(day: nil, plan: true) == "Ready when you are.")
    }

    @Test func aDayKnownFromTargetsBeatsHavingNoPlan() {
        #expect(text(day: .easy, plan: false) == "Easy day. Keep it easy.")
    }

    @Test func withNoPlanTheTargetSaysTheDay() {
        #expect(TodayStatement.dayType(target: .long, plan: nil, date: "2026-12-21") == .long)
        #expect(TodayStatement.dayType(target: nil, plan: nil, date: "2026-12-21") == nil)
        #expect(TodayStatement.dayType(target: .rest, plan: nil, date: "2026-12-21") == nil)
    }

    @Test func noPlanIsKnownOnlyOnceTheServerHasSaidSo() {
        #expect(TodayStatement.isNoPlan(.empty))
        #expect(!TodayStatement.isNoPlan(nil))
        #expect(!TodayStatement.isNoPlan(.loading))
        #expect(!TodayStatement.isNoPlan(.error(.offline)))
    }

    @Test func thePlanSaysTheDayWhenThereIsNoTarget() throws {
        func day(
            intensity: String,
            minutes: Int,
            status: String = "planned",
            sport: String = "run"
        ) throws -> DayType? {
            let plan = try plan(intensity: intensity, minutes: minutes, status: status, sport: sport)
            return TodayStatement.dayType(target: nil, plan: plan, date: "2026-12-21")
        }
        #expect(try day(intensity: "easy", minutes: 40) == .easy)
        #expect(try day(intensity: "threshold", minutes: 50) == .hard)
        #expect(try day(intensity: "easy", minutes: 30, sport: "hiit") == .hard)
        #expect(try day(intensity: "easy", minutes: 90) == .long)
        #expect(try day(intensity: "vo2", minutes: 50, status: "skipped") == .rest)
        let other = try plan(intensity: "easy", minutes: 40, status: "planned", sport: "run")
        #expect(TodayStatement.dayType(target: nil, plan: other, date: "2026-12-22") == .rest)
        #expect(TodayStatement.dayType(target: .hard, plan: other, date: "2026-12-22") == .hard)
        #expect(TodayStatement.dayType(target: .rest, plan: other, date: "2026-12-21") == .easy)
    }

    @Test func restReadsAsRestOnlyInsideAPlan() {
        #expect(text(day: .rest, plan: false) == "No plan yet. Build one.")
    }

    @Test func aRaceIsAHardDay() throws {
        let race = try plan(intensity: "easy", minutes: 40, status: "planned", sport: "run", title: "Race: 10 km")
        #expect(TodayStatement.dayType(target: nil, plan: race, date: "2026-12-21") == .hard)
        let other = try plan(intensity: "easy", minutes: 40, status: "planned", sport: "run", title: "Embrace it")
        #expect(TodayStatement.dayType(target: nil, plan: other, date: "2026-12-21") == .easy)
    }

    @Test func theHeroReadingsSayTheChangeAgainstTheRecentMean() {
        #expect(TodayRules.sleepReading(seconds: 27_720).value == "7 h 42")
        #expect(TodayRules.sleepReading(seconds: 28_980).value == "8 h 03")
        #expect(TodayRules.hrvReading(today: 62, earlier: []).value == "62 ms")
        #expect(TodayRules.hrvReading(today: 62, earlier: [55, 57]).value == "+6 ms")
        #expect(TodayRules.hrvReading(today: 50, earlier: [56]).value == "-6 ms")
        #expect(TodayRules.hrvReading(today: 56, earlier: [56]).value == "0 ms")
        #expect(TodayRules.hrvBaselineStart(today: "2026-12-22") == "2026-11-24")
    }

    @Test func theNextMealFollowsTheClock() {
        let slots: [MealSlot] = [.breakfast, .lunch, .dinner]
        #expect(TodayRules.nextMeal(among: slots, hour: 7) == .breakfast)
        #expect(TodayRules.nextMeal(among: slots, hour: 10) == .lunch)
        #expect(TodayRules.nextMeal(among: slots, hour: 15) == .dinner)
        #expect(TodayRules.nextMeal(among: slots, hour: 21) == nil)
        #expect(TodayRules.nextMeal(among: [], hour: 7) == nil)
    }

    @Test func theHeroSummaryReadsDateReadinessThenStatement() {
        #expect(
            TodayRules.heroSummary(date: "Tuesday 22/12/2026", readiness: 86, statement: "Hard day. Eat for it.")
                == "Tuesday 22/12/2026. Readiness 86 of 100. Hard day. Eat for it."
        )
        #expect(
            TodayRules.heroSummary(date: "Today", readiness: 86, stats: ["Sleep 8h", "HRV 62 ms"], statement: "Go.")
                == "Today. Readiness 86 of 100. Sleep 8h, HRV 62 ms. Go."
        )
        #expect(
            TodayRules.heroSummary(date: "Tuesday 22/12/2026", readiness: nil, statement: "Ready when you are.")
                == "Tuesday 22/12/2026. Readiness not available yet. Ready when you are."
        )
    }

    @Test func initialsComeFromTheFirstAndLastName() {
        #expect(TodayRules.initials("Alex Tane") == "AT")
        #expect(TodayRules.initials("alex van der berg") == "AB")
        #expect(TodayRules.initials("Alex") == "A")
        #expect(TodayRules.initials("  ") == nil)
        #expect(TodayRules.initials(nil) == nil)
    }

    private func plan(
        intensity: String,
        minutes: Int,
        status: String,
        sport: String,
        title: String = "Session"
    ) throws -> TrainingPlan {
        let json = """
        {"id":"plan-1","userId":"user-1","goalId":"goal-1","status":"active","startDate":"2026-12-21",
        "weeks":[{"index":0,"focus":"Base","plannedLoad":100,"days":[{"id":"w1","date":"2026-12-21",
        "sport":"\(sport)","title":"\(title)","purpose":"Test","durationMin":\(minutes),
        "intensity":"\(intensity)","steps":[],"status":"\(status)","completedWorkoutId":null}]}],
        "rationale":"Test","generatedBy":{"model":"test","at":"2026-12-20T00:00:00Z"}}
        """
        return try StrictJSONDecoder().decode(TrainingPlan.self, from: Data(json.utf8))
    }
}
