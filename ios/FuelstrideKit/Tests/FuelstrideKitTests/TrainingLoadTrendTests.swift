import Foundation
import Testing
@testable import FuelstrideKit

@Suite struct TrainingLoadTrendTests {
    private func day(_ date: String, load: Double) throws -> DailySummary {
        let json = """
        {
          "date": "\(date)",
          "sleepS": null,
          "restingHr": null,
          "hrvMs": null,
          "steps": null,
          "activeEnergyKJ": null,
          "weightKg": null,
          "load": \(load),
          "readiness": null
        }
        """
        return try StrictJSONDecoder().decode(DailySummary.self, from: Data(json.utf8))
    }

    private func days(_ entries: [(String, Double)]) throws -> [DailySummary] {
        try entries.map { try day($0.0, load: $0.1) }
    }

    @Test func emptyDaysProduceEmptySeries() {
        let trend = TrainingLoadTrend.fitnessFatigue(from: [])
        #expect(trend.fitness.isEmpty)
        #expect(trend.fatigue.isEmpty)
    }

    @Test func timeConstantsAreSevenAndFortyTwoDays() {
        #expect(TrainingLoadTrend.fatigueTimeConstantDays == 7)
        #expect(TrainingLoadTrend.fitnessTimeConstantDays == 42)
    }

    @Test func firstDayIsWeightedByTheTimeConstant() throws {
        let trend = TrainingLoadTrend.fitnessFatigue(from: try days([("2026-12-20", 100)]))
        let fatigue = trend.fatigue.first?.value
        let fitness = trend.fitness.first?.value
        #expect(fatigue?.isClose(to: 100 * (1 - exp(-1.0 / 7))) == true)
        #expect(fitness?.isClose(to: 100 * (1 - exp(-1.0 / 42))) == true)
        #expect(trend.fatigue.first?.date == "2026-12-20")
        #expect(trend.fitness.first?.date == "2026-12-20")
    }

    @Test func seriesSortsByDateAndFollowsTheRecurrence() throws {
        let trend = TrainingLoadTrend.fitnessFatigue(from: try days([
            ("2026-12-21", 200),
            ("2026-12-19", 100),
            ("2026-12-20", 0)
        ]))
        #expect(trend.fatigue.map(\.date) == ["2026-12-19", "2026-12-20", "2026-12-21"])
        let fatigueAlpha = 1 - exp(-1.0 / 7)
        let fitnessAlpha = 1 - exp(-1.0 / 42)
        let fatigue1 = 100 * fatigueAlpha
        let fatigue2 = fatigue1 + fatigueAlpha * (0 - fatigue1)
        let fatigue3 = fatigue2 + fatigueAlpha * (200 - fatigue2)
        let fitness1 = 100 * fitnessAlpha
        let fitness2 = fitness1 + fitnessAlpha * (0 - fitness1)
        let fitness3 = fitness2 + fitnessAlpha * (200 - fitness2)
        let fatigue = trend.fatigue
        let fitness = trend.fitness
        #expect(try #require(fatigue.first).value.isClose(to: fatigue1))
        #expect(try #require(fatigue.dropFirst().first).value.isClose(to: fatigue2))
        #expect(try #require(fatigue.dropFirst(2).first).value.isClose(to: fatigue3))
        #expect(try #require(fitness.first).value.isClose(to: fitness1))
        #expect(try #require(fitness.dropFirst().first).value.isClose(to: fitness2))
        #expect(try #require(fitness.dropFirst(2).first).value.isClose(to: fitness3))
    }
}

private extension Double {
    func isClose(to other: Double) -> Bool {
        abs(self - other) < 0.000001
    }
}
