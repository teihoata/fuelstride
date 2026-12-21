import Testing
@testable import FuelstrideDesign

@Suite struct AccessibilitySummaryTests {
    @Test func summarisesAnEmptyTrend() {
        #expect(AccessibilitySummary.trend(values: []) == "No data yet.")
        #expect(AccessibilitySummary.trend(values: [8], unit: "kJ") == "Today 8 kJ.")
    }

    @Test func summarisesATrend() {
        let summary = AccessibilitySummary.trend(values: [8, 10, 14, 12.5], unit: "kJ")
        #expect(summary == "Trend from 8 to 12.5 kJ. High 14 kJ, low 8 kJ.")
        let plain = AccessibilitySummary.trend(values: [1, 2])
        #expect(plain == "Trend from 1 to 2. High 2, low 1.")
    }

    @Test func sharesSumToOneAndHandleZero() {
        let shares = AccessibilitySummary.shares(of: [10, 30, 60])
        #expect(abs(shares.reduce(0, +) - 1) < 0.0001)
        #expect(AccessibilitySummary.shares(of: [0, 0]) == [0, 0])
        #expect(AccessibilitySummary.shares(of: [-1, 0]) == [0, 0])
    }

    @Test func summarisesHeartRateZones() {
        let summary = AccessibilitySummary.zones(values: [5, 15, 30, 25, 25])
        #expect(summary == "Zone 1 5%, Zone 2 15%, Zone 3 30%, Zone 4 25%, Zone 5 25%.")
        #expect(AccessibilitySummary.zones(values: [0, 0, 0, 0, 0]) == "No heart-rate zone data yet.")
    }

    @Test func summarisesMacrosAndPercentages() {
        let summary = AccessibilitySummary.macros(proteinG: 120, carbsG: 180, fatG: 60)
        #expect(summary == "Protein 120 g, 33%; Carbohydrate 180 g, 50%; Fat 60 g, 17%.")
        #expect(AccessibilitySummary.macros(proteinG: 0, carbsG: 0, fatG: 0) == "No macro data yet.")
        #expect(AccessibilitySummary.percent(0.725) == "73%")
        #expect(AccessibilitySummary.percent(-1) == "0%")
        #expect(AccessibilitySummary.percent(2) == "100%")
    }
}
