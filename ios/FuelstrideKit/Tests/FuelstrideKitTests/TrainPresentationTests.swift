import Foundation
import Testing
@testable import FuelstrideKit

private func session(
    _ id: String,
    _ date: String,
    minutes: Double = 50,
    intensity: String = "threshold",
    title: String = "Intervals",
    status: String = "planned"
) -> String {
    """
    {"id":"\(id)","date":"\(date)","sport":"run","title":"\(title)","purpose":"p",
    "durationMin":\(minutes),"intensity":"\(intensity)","steps":[],"status":"\(status)"}
    """
}

private struct Week {
    let load: Double
    let days: [String]
}

private func plan(start: String = "2026-12-07", weeks: [Week]) throws -> TrainingPlan {
    let weekJSON = weeks.enumerated().map { offset, week in
        let days = week.days.joined(separator: ",")
        return """
        {"index":\(offset + 1),"focus":"Build","plannedLoad":\(week.load),"days":[\(days)]}
        """
    }
    let json = """
    {"id":"p","userId":"u","goalId":"g","status":"active","startDate":"\(start)",
    "weeks":[\(weekJSON.joined(separator: ","))],"rationale":"r",
    "generatedBy":{"model":"m","at":"2026-12-01T00:00:00Z"}}
    """
    return try StrictJSONDecoder().decode(TrainingPlan.self, from: Data(json.utf8))
}

@Suite struct TrainWeekTests {
    @Test(arguments: [
        ("Base building", "Base"), ("Build", "Build"), ("Cutback week", "Recover"),
        ("Taper", "Taper"), ("Race week", "Race"), ("Peak", "Peak"), ("Threshold", "Sharpen"),
        ("Something else", "Train")
    ])
    func phaseComesFromTheFocus(focus: String, word: String) {
        #expect(TrainWeek.phase(focus: focus) == word)
    }

    @Test func statementAndEyebrow() {
        #expect(TrainWeek.statement(index: 3, focus: "Build") == "Week 3. Build.")
        #expect(TrainWeek.eyebrow(index: 3, count: 12, today: "2026-12-22") == "Week 3 of 12 · 21/12 – 27/12")
    }

    @Test func currentWeekIsClampedToThePlan() throws {
        let value = try plan(weeks: [Week(load: 100, days: []), Week(load: 120, days: []), Week(load: 130, days: [])])
        #expect(TrainWeek.current(of: value, today: "2026-12-01")?.index == 1)
        #expect(TrainWeek.current(of: value, today: "2026-12-16")?.index == 2)
        #expect(TrainWeek.current(of: value, today: "2027-02-01")?.index == 3)
    }

    @Test func aPlanStartingMidweekCountsItsWeeksFromThatDay() throws {
        let value = try plan(start: "2026-12-24", weeks: [
            Week(load: 100, days: [session("a", "2026-12-28")]),
            Week(load: 120, days: [session("b", "2026-12-31")])
        ])
        // The Monday after a Thursday start is still in week 1.
        #expect(TrainWeek.current(of: value, today: "2026-12-28")?.index == 1)
        #expect(TrainWeek.current(of: value, today: "2026-12-31")?.index == 2)
        // The calendar week 28/12 to 03/01 shows the sessions of both plan weeks.
        let days = TrainSkyline.days(today: "2026-12-28", plan: value, dailyLoads: [:], statuses: [:])
        #expect(days[0].load == 100)
        #expect(days[3].load == 120)
        #expect(TrainWeek.finishedOn(value, today: "2027-01-06") == nil)
        #expect(TrainWeek.finishedOn(value, today: "2027-01-07") == "2027-01-06")
    }
}

@Suite struct TrainSkylineTests {
    @Test func usesRecordedLoadThenSharesThePlannedLoad() throws {
        let value = try plan(start: "2026-12-21", weeks: [Week(load: 300, days: [
            session("a", "2026-12-21"), session("b", "2026-12-24"), session("c", "2026-12-26")
        ])])
        let days = TrainSkyline.days(
            today: "2026-12-22",
            plan: value,
            dailyLoads: ["2026-12-21": 85],
            statuses: ["c": .skipped]
        )
        #expect(days.count == 7)
        #expect(days[0].load == 85)
        #expect(days[1].isRest && days[1].isToday)
        #expect(days[3].isFuture)
        #expect(days[3].load == 100)
        #expect(days[5].load == 0)
        #expect(!days[5].isRest)
        #expect(days[5].status == .skipped)
        #expect(days[3].spokenLabel == "Thursday 24, planned")
        #expect(days[3].letter == "T")
    }

    @Test func aPastPlannedSessionNotDoneStandsAtZero() throws {
        let value = try plan(start: "2026-12-21", weeks: [Week(load: 100, days: [session("a", "2026-12-21")])])
        let days = TrainSkyline.days(today: "2026-12-23", plan: value, dailyLoads: [:], statuses: [:])
        #expect(days[0].load == 0)
        #expect(!days[0].isRest)
    }

    @Test func noPlanLeavesRestDays() {
        let days = TrainSkyline.days(today: "2026-12-22", plan: nil, dailyLoads: [:], statuses: [:])
        #expect(days.filter(\.isRest).count == 7)
    }
}

@Suite struct PlanComparisonTests {
    @Test func comparesTheSameCalendarWeek() throws {
        let current = try plan(start: "2026-12-21", weeks: [Week(load: 300, days: [
            session("a", "2026-12-22"), session("b", "2026-12-24", title: "Long run")
        ])])
        let proposed = try plan(start: "2026-12-21", weeks: [Week(load: 320, days: [
            session("x", "2026-12-22"), session("y", "2026-12-26", title: "Long run")
        ])])
        let changes = PlanComparison.weeks(current: current, proposed: proposed)
        #expect(changes.count == 1)
        #expect(changes[0].beforeLoad == 300)
        #expect(changes[0].changedDates == ["2026-12-24", "2026-12-26"])
        #expect(PlanComparison.footnote(changes) == "2 days change across 1 week")
    }

    @Test func aFirstPlanHasNothingBefore() throws {
        let proposed = try plan(start: "2026-12-21", weeks: [Week(load: 320, days: [session("x", "2026-12-22")])])
        let changes = PlanComparison.weeks(current: nil, proposed: proposed)
        #expect(changes[0].before.isEmpty)
        #expect(changes[0].beforeLoad == nil)
        #expect(PlanComparison.footnote(changes) == "1 day changes across 1 week")
        #expect(PlanComparison.footnote([]) == "No sessions change")
    }
}

@Suite struct WorkoutHeroTests {
    @Test func distanceWinsOverDuration() {
        #expect(WorkoutHero.make(distanceM: 10_000, durationS: 3120).text == "10.0")
        #expect(WorkoutHero.make(distanceM: 800, durationS: 600).unit == "m")
        let short = WorkoutHero(kind: .duration, text: "52", unit: "min")
        #expect(WorkoutHero.make(distanceM: nil, durationS: 3120) == short)
        #expect(WorkoutHero.make(distanceM: nil, durationS: 7500).text == "2:05")
    }

    @Test func plannedDistanceNeedsEveryStep() throws {
        let decode = { (json: String) in
            try StrictJSONDecoder().decode([WorkoutStep].self, from: Data(json.utf8))
        }
        let whole = try decode(#"[{"description":"a","distanceM":1600,"repeats":4}]"#)
        #expect(WorkoutHero.plannedDistanceM(steps: whole) == 6400)
        let partial = try decode(#"[{"description":"a","distanceM":1600},{"description":"b","durationMin":5}]"#)
        #expect(WorkoutHero.plannedDistanceM(steps: partial) == nil)
    }

    @Test func intensityZones() {
        #expect(TrainIntensity.zone(for: .threshold) == 4)
        #expect(TrainIntensity.zone(for: .strength) == nil)
    }

    @Test func heroSummaryAndReadingOrder() {
        let days = TrainSkyline.days(today: "2026-12-22", plan: nil, dailyLoads: ["2026-12-21": 40], statuses: [:])
        let text = HeroReadingOrder.summary(eyebrow: "Week 3 of 12", statement: "Week 3. Build.", days: days)
        #expect(text == "Week 3 of 12. Week 3. Build. 1 training day, 6 rest days.")
        #expect(HeroReadingOrder.eyebrow > HeroReadingOrder.headline)
        #expect(HeroReadingOrder.headline > HeroReadingOrder.chart)
    }
}
