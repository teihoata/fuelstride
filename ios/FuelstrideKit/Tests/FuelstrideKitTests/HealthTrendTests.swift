import Foundation
import Testing
@testable import FuelstrideKit

@Suite struct HealthTrendTests {
    private func day(_ date: String, sleepS: Double? = nil, weightKg: Double? = nil) throws -> DailySummary {
        let json = """
        {
          "date": "\(date)",
          "sleepS": \(sleepS.map { "\($0)" } ?? "null"),
          "restingHr": null,
          "hrvMs": null,
          "steps": null,
          "activeEnergyKJ": null,
          "weightKg": \(weightKg.map { "\($0)" } ?? "null"),
          "load": 0,
          "readiness": null
        }
        """
        return try StrictJSONDecoder().decode(DailySummary.self, from: Data(json.utf8))
    }

    private func nights(_ count: Int, last: String = "2026-12-26") throws -> [DailySummary] {
        try (0..<count).map { try day(HealthTrend.shift(last, by: -$0), sleepS: 25_500) }
    }

    @Test func missingDaysKeepTheirPlaceAndAreNeverZeros() throws {
        let days = try [
            day("2026-12-20", weightKg: 72.4),
            day("2026-12-21"),
            day("2026-12-24", weightKg: 72)
        ]
        let trend = HealthTrend.make(.weight, range: .fourWeeks, days: days, today: "2026-12-26")
        #expect(trend.points.map(\.position) == [21, 25])
        #expect(trend.points.map(\.value) == [72.4, 72])
        #expect(trend.span == 28)
        #expect(trend.firstDateText == "29/11/2026")
        #expect(trend.lastDateText == "26/12/2026")
        #expect(trend.spokenSummary == "Weight, last 4 weeks. Recorded on 2 of 28 days. "
            + "Low 72.0 kilograms, high 72.4 kilograms, latest 72.0 kilograms on 24/12/2026.")
    }

    @Test func sleepNeedsAWeek() throws {
        let six = HealthTrend.make(.sleep, range: .fourWeeks, days: try nights(6), today: "2026-12-26")
        #expect(six.emptyMessage == "Needs a week of sleep data.")
        #expect(six.points.isEmpty)
        let seven = HealthTrend.make(.sleep, range: .fourWeeks, days: try nights(7), today: "2026-12-26")
        #expect(seven.emptyMessage == nil)
        #expect(seven.points.count == 7)
    }

    @Test func anOlderHistoryShowsOnLongerRangesOnly() throws {
        let days = try nights(8, last: "2026-10-30")
        let short = HealthTrend.make(.sleep, range: .fourWeeks, days: days, today: "2026-12-26")
        #expect(short.emptyMessage == "No sleep recorded in the last 4 weeks.")
        let long = HealthTrend.make(.sleep, range: .threeMonths, days: days, today: "2026-12-26")
        #expect(long.points.count == 8)
    }

    @Test func emptyMessagesNameTheMeasure() {
        #expect(HealthTrend.make(.weight, range: .year, days: [], today: "2026-12-26").emptyMessage
            == "Needs two weigh-ins.")
        #expect(HealthTrend.make(.hrv, range: .year, days: [], today: "2026-12-26").emptyMessage
            == "Needs a week of HRV data.")
    }

    @Test func valuesReadAsAPersonWouldSayThem() {
        #expect(HealthMeasure.sleep.text(25_500) == "7 h 5 min")
        #expect(HealthMeasure.sleep.spoken(3_660) == "1 hour 1 minute")
        #expect(HealthMeasure.sleep.text(28_800) == "8 h")
        #expect(HealthMeasure.weight.text(72.44) == "72.4 kg")
        #expect(HealthMeasure.hrv.text(61.6) == "62 ms")
    }

    @Test func formIsSigned() {
        #expect(FitnessText.form(4.4) == "Form +4: fitness minus fatigue.")
        #expect(FitnessText.form(-18.75) == "Form −19: fitness minus fatigue.")
        #expect(FitnessText.form(0.2) == "Form 0: fitness minus fatigue.")
    }
}
