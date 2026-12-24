import Testing
@testable import FuelstrideKit

@Suite struct FuelPresentationTests {
    @Test func hardAndRestDaysWinOverALongSessionTomorrow() {
        #expect(FuelDayStatement.text(today: .hard, tomorrow: .long) == "Hard day. Eat for it.")
        #expect(FuelDayStatement.text(today: .rest, tomorrow: .long) == "Rest day. Eat steady.")
        #expect(FuelDayStatement.text(today: .rest, tomorrow: .long, noPlan: true) == "No plan. Eat steady.")
    }

    @Test func aLongSessionTomorrowComesBeforeTheDefault() {
        #expect(FuelDayStatement.text(today: .easy, tomorrow: .long) == "Long one tomorrow. Carbs tonight.")
        #expect(FuelDayStatement.text(today: .long, tomorrow: .long) == "Long one tomorrow. Carbs tonight.")
        #expect(FuelDayStatement.text(today: nil, tomorrow: .long) == "Long one tomorrow. Carbs tonight.")
    }

    @Test func everyOtherDayFuelsTheWork() {
        #expect(FuelDayStatement.text(today: .easy, tomorrow: .hard) == "Fuel the work.")
        #expect(FuelDayStatement.text(today: .long, tomorrow: nil) == "Fuel the work.")
        #expect(FuelDayStatement.text(today: nil, tomorrow: nil) == "Fuel the work.")
    }

    @Test func fluidUsesLitresWithOneDecimalFromOneLitre() {
        #expect(Formatters.formatFluid(millilitres: 3000) == "3.0 L")
        #expect(Formatters.formatFluid(millilitres: 2540) == "2.5 L")
        #expect(Formatters.formatFluid(millilitres: 1000) == "1.0 L")
        #expect(Formatters.formatFluid(millilitres: 999.6) == "1.0 L")
        #expect(Formatters.formatFluid(millilitres: 999) == "999 ml")
        #expect(Formatters.formatFluid(millilitres: 250) == "250 ml")
    }

    @Test func voiceOverReadsTheHeroFromTheTop() {
        let ordered = FuelHeroElement.allCases.sorted { $0.sortPriority > $1.sortPriority }
        #expect(ordered == [.weekStrip, .statement, .plate, .details])
    }

    @Test func theHeroSummaryNamesEveryTarget() {
        let summary = FuelHeroSummary.details(proteinG: 135, carbsG: 420, fatG: 95, fibreG: 35, fluidMl: 3000)
        #expect(summary == "Protein 135 g, carbohydrate 420 g, fat 95 g, fibre 35 g, fluid 3.0 L.")
    }
}
