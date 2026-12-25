import Foundation
import Testing
@testable import FuelstrideKit

@Suite struct RefuelCardTests {
    /// 6:40 pm to 8:40 pm on 21/12/2026 in Auckland.
    private static let finishedAt = "2026-12-21T05:40:00Z"
    private static let eatBy = "2026-12-21T07:40:00Z"

    private func date(_ iso: String) throws -> Date {
        try #require(Formatters.parseISODateTime(iso))
    }

    private func meal(servings: Double = 1, carbsG: Double = 82) -> RefuelMeal {
        RefuelMeal(
            slot: .dinner,
            recipeId: "recipe-1",
            title: "Chicken rice bowl",
            servings: servings,
            carbsG: carbsG,
            proteinG: 38
        )
    }

    private func guidance(
        minutes: Double = 52,
        effort: RefuelEffort = .hard,
        amounts: RefuelAmounts? = RefuelAmounts(carbsG: 75, proteinG: 20, fluidMl: 600),
        weightKnown: Bool = true,
        again: Bool = false,
        meal: RefuelMeal? = nil,
        covers: Bool = false
    ) -> RefuelGuidance {
        RefuelGuidance(
            workoutId: "workout-1",
            sport: .run,
            durationMin: minutes,
            effort: effort,
            finishedAt: Self.finishedAt,
            eatBy: Self.eatBy,
            amounts: amounts,
            weightKnown: weightKnown,
            anotherSessionToday: again,
            nextMeal: meal,
            nextMealCovers: covers
        )
    }

    private func card(_ guidance: RefuelGuidance?, now: String = "2026-12-21T06:00:00Z", eaten: String? = nil) throws
        -> RefuelCard? {
        RefuelCard(guidance: guidance, now: try date(now), eatenAt: try eaten.map(date))
    }

    @Test func itSaysTheAmountsTheTimeAndTheMealThatCoversIt() throws {
        let card = try #require(try card(guidance(meal: meal(), covers: true)))
        #expect(card.eyebrow == "Eat by 8:40 pm")
        #expect(card.amounts == RefuelCard.Amounts(carbsG: 75, proteinG: 20, fluid: "600 ml"))
        #expect(card.reason == "After your hard 52 min run.")
        #expect(card.mealLine == "Dinner covers it: Chicken rice bowl.")
        #expect(card.weightLine == nil)
        #expect(card.step == .openFuel)
        #expect(card.stage == .amounts)
        #expect(card.spokenAmounts
            == "Eat by 8:40 pm: 75 grams of carbs, 20 grams of protein and 600 ml of fluid.")
    }

    @Test func itOffersTheCoachWhenNoMealCoversIt() throws {
        let short = guidance(minutes: 130, weightKnown: false, again: true, meal: meal(servings: 0.5, carbsG: 41))
        let card = try #require(try card(short))
        #expect(card.reason == "After your hard 2 h 10 min run. You train again today, so eat soon.")
        #expect(card.mealLine
            == "Dinner falls short: 0.5 servings of Chicken rice bowl has 41 g carbs and 38 g protein.")
        #expect(card.weightLine == "Based on a typical weight. Add yours in Settings.")
        #expect(card.step == .askCoach)
        #expect(try self.card(guidance())?.mealLine == "No planned meal in time. The coach can suggest something.")
    }

    @Test func aLightSessionLeavesItToTheNextMeal() throws {
        let light = guidance(minutes: 60, effort: .easy, amounts: nil, weightKnown: false, meal: meal(), covers: true)
        let card = try #require(try card(light))
        #expect(card.amounts == nil)
        #expect(card.eyebrow == "Refuel")
        #expect(card.reason == "After your easy 1 h run.")
        #expect(card.mealLine == "Next: dinner, Chicken rice bowl.")
        #expect(card.weightLine == nil)
        #expect(card.step == .openFuel)
        #expect(card.stage == .nextMeal)
    }

    @Test func itStepsDownOnceTheWindowPassesOrThePersonHasEaten() throws {
        #expect(try card(nil) == nil)
        #expect(try card(guidance(), now: "2026-12-21T07:39:00Z") != nil)
        #expect(try card(guidance(), now: Self.eatBy) == nil)
        #expect(try card(guidance(), eaten: "2026-12-21T05:50:00Z") == nil)
        // Eaten after an earlier workout, not this one.
        #expect(try card(guidance(), eaten: "2026-12-21T01:00:00Z") != nil)
    }

    @Test func theMarkIsKept() throws {
        let suite = "refuel-marks-\(UUID().uuidString)"
        let marks = DefaultsRefuelMarks(suiteName: suite)
        #expect(marks.eatenAt() == nil)
        let now = try date(Self.finishedAt)
        marks.markEaten(at: now)
        #expect(DefaultsRefuelMarks(suiteName: suite).eatenAt() == now)
        UserDefaults(suiteName: suite)?.removePersistentDomain(forName: suite)
    }
}
