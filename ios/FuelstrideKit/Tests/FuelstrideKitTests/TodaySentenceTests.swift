import Testing
@testable import FuelstrideKit

@Suite struct TodaySentenceTests {
    @Test func aSummaryIsEndedOnce() {
        #expect(TodayRules.sentence("A plan starting 25/12/2026") == "A plan starting 25/12/2026.")
        #expect(TodayRules.sentence("A four-week block.") == "A four-week block.")
    }
}
