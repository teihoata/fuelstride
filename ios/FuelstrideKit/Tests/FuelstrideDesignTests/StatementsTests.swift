import Testing
@testable import FuelstrideDesign

@Suite struct StatementsTests {
    @Test func dayStatementsAreWrittenNotGenerated() {
        #expect(Statements.day(.rest) == "Rest. You earned it.")
        #expect(Statements.day(.easy) == "Easy day. Keep it easy.")
        #expect(Statements.day(.hard) == "Hard day. Eat for it.")
        #expect(Statements.day(.long) == "Long run tomorrow. Carbs tonight.")
        for kind in DayKind.allCases {
            #expect(!Statements.day(kind).isEmpty)
        }
    }

    @Test func statementsBreakOnlyBetweenSentences() {
        #expect(Statements.statementLines("Hard day. Eat for it.") == ["Hard day.", "Eat for it."])
        #expect(Statements.statementLines("Rest. You earned it.") == ["Rest.", "You earned it."])
        #expect(
            Statements.statementLines("Long run tomorrow. Carbs tonight.")
                == ["Long run tomorrow.", "Carbs tonight."]
        )
        #expect(Statements.statementLines("No workouts yet") == ["No workouts yet"])
        #expect(Statements.statementLines("Couldn't load your plan") == ["Couldn't load", "your plan"])
        #expect(Statements.statementLines("Couldn't reach the shop") == ["Couldn't reach", "the shop"])
        #expect(Statements.statementLines("Rest day") == ["Rest day"])
        #expect(Statements.statementLines("  One.   Two!  ") == ["One.", "Two!"])
        #expect(Statements.statementLines("") == [])
        #expect(
            Statements.statementText("Easy day. Keep it easy.") == "Easy day.\nKeep it easy."
        )
    }

    @Test func readinessStatementsAreKindAndNeverGuilt() {
        #expect(Statements.readiness(86) == "Ready to go. Make it count.")
        #expect(Statements.readiness(70) == "Steady. Keep it even.")
        #expect(Statements.readiness(50) == "Easy does it today.")
        #expect(Statements.readiness(20) == "Rest. You earned it.")
        for score in [-5, 0, 39, 40, 59, 60, 79, 80, 100, 140] {
            #expect(!Statements.readiness(score).isEmpty)
        }
    }

    @Test func summariesUsePluralAndGroupedFigures() {
        #expect(Statements.itemsLeft(0) == "Estimated total · all ticked off")
        #expect(Statements.itemsLeft(1) == "Estimated total · 1 item left")
        #expect(Statements.itemsLeft(14) == "Estimated total · 14 items left")
        #expect(Statements.kilojoules(0) == "0 kJ")
        #expect(Statements.kilojoules(12480) == "12,480 kJ")
        #expect(Statements.kilojoules(-950) == "-950 kJ")
        #expect(Statements.kilojoules(1_000_000) == "1,000,000 kJ")
    }
}
