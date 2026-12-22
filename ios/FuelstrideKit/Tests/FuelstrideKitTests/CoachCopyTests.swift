import Testing
@testable import FuelstrideKit

@Suite struct CoachCopyTests {
    @Test func thereAreThreeSuggestions() {
        #expect(CoachCopy.suggestions.count == 3)
    }

    @Test func theCompactTitleIsShorterThanTheEmptyStatement() {
        #expect(CoachCopy.compactTitle.count < CoachCopy.statement.count)
    }

    @Test func toolLinesSayTheirStateInWords() {
        #expect(CoachCopy.toolLine(label: "Reading your plan", finished: false) == "Reading your plan…")
        #expect(CoachCopy.toolLine(label: "Reading your plan", finished: true) == "Reading your plan · done")
        #expect(CoachCopy.toolSpoken(label: "Reading your plan", finished: false) == "Reading your plan, in progress")
    }

    @Test func theDisclaimerStillSaysItIsNotMedicalAdvice() {
        #expect(CoachCopy.disclaimer.contains("not medical advice"))
        #expect(CoachCopy.disclaimerDetail.contains("health professional"))
        #expect(CoachCopy.guidanceNote ==
            "General guidance, not medical advice. Talk to a health professional about injury or illness.")
    }
}
