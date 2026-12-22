import Testing
@testable import FuelstrideDesign

@Suite struct RollingNumbersTests {
    @Test func alignsColumnsToTheRight() {
        let plan = RollingNumbers.plan(from: "72", to: "86")
        #expect(plan.text == "86")
        #expect(plan.columns.count == 2)
        #expect(plan.columns.map(\.to) == ["8", "6"])
        #expect(plan.columns[0].startDigit == 7)
        #expect(plan.columns[0].endDigit == 8)
        #expect(plan.columns[1].startDigit == 2)
        #expect(plan.columns[1].endDigit == 6)
    }

    @Test func rollsDigitsBetweenTheirValues() {
        let plan = RollingNumbers.plan(from: "0", to: "86")
        #expect(plan.columns.count == 2)
        #expect(plan.columns[0].changes)
        #expect(plan.columns[0].digit(at: 0) == 0)
        #expect(plan.columns[0].digit(at: 1) == 8)
        #expect(plan.columns[0].digit(at: 0.5) == 4)
        #expect(plan.columns[1].digit(at: 0.5) == 3)
        #expect(plan.digits(at: -1) == [0, 0])
        #expect(plan.digits(at: 2) == [8, 6])
    }

    @Test func leavesSeparatorsAndSignsStill() {
        let plan = RollingNumbers.plan(from: "$86.40", to: "$96.45")
        #expect(plan.columns[0].to == "$")
        #expect(!plan.columns[0].isDigit)
        #expect(plan.columns[0].digit(at: 0.5) == nil)
        #expect(plan.columns[3].to == ".")
        #expect(!plan.columns[3].isDigit)
        #expect(plan.columns[1].digit(at: 0.5) == 8.5)
        #expect(plan.columns[2].digit(at: 1) == nil)
        #expect(plan.columns[5].digit(at: 1) == 5)
        #expect(RollingNumbers.offset(for: plan.columns[1], progress: 0.25) == 0.25)
        #expect(RollingNumbers.offset(for: plan.columns[0], progress: 0.25) == 0)
    }

    @Test func formatsDollarsFromCents() {
        #expect(RollingNumbers.dollars(cents: 8640) == "$86.40")
        #expect(RollingNumbers.dollars(cents: 5) == "$0.05")
        #expect(RollingNumbers.dollars(cents: 0) == "$0.00")
        #expect(RollingNumbers.dollars(cents: -120) == "-$1.20")
    }
}
