import Testing
@testable import FuelstrideDesign

@Suite struct ReadingOrderTests {
    @Test func voiceOverReadsNavigationThenTheHeroThenTheContent() {
        let order = ReadingPart.allCases.sorted { $0.priority > $1.priority }
        #expect(order == [.navigation, .eyebrow, .headline, .detail, .content])
    }

    @Test func theHeroSummaryReadsAsSentences() {
        let text = HeroSummary.text(eyebrow: "Your goal", headline: "What are you training for?", detail: nil)
        #expect(text == "Your goal. What are you training for?")
        #expect(HeroSummary.text(eyebrow: "Coach", headline: "Ask me.", detail: "  ") == "Coach. Ask me.")
    }

    @Test func stepCounterIsSpokenOnlyForNumberedSteps() {
        #expect(HeroSummary.step(3, of: 7) == "Step 3 of 7")
        #expect(HeroSummary.step(nil, of: 7).isEmpty)
    }
}
