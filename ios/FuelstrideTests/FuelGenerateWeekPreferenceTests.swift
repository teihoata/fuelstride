import Foundation
import Testing
@testable import Fuelstride
@testable import FuelstrideKit

/// Week choice, and never generating from preferences the server does not hold.
@MainActor
@Suite struct FuelGenerateWeekPreferenceTests {
    private func makeModel(
        harness: FuelTestHarness,
        today: String = FuelTestData.today
    ) -> FuelGenerateWeekViewModel {
        FuelGenerateWeekViewModel(services: harness.services, today: today, maxPolls: 3) {}
    }

    @Test(arguments: [("2026-12-23", "2026-12-21"), ("2026-12-24", "2026-12-28")])
    func defaultsToTheUsefulWeek(today: String, weekStart: String) async {
        let harness = FuelTestHarness()
        let model = makeModel(harness: harness, today: today)
        await model.load()
        await model.generate()
        #expect(harness.nutrition.generateWeekStarts == [weekStart])
    }

    @Test func theOtherWeekCanBeChosen() async {
        let harness = FuelTestHarness()
        let model = makeModel(harness: harness)
        await model.load()
        model.choose(.nextWeek)
        await model.generate()
        #expect(harness.nutrition.generateWeekStarts == ["2026-12-28"])
    }

    @Test func neverGeneratesFromASavedCopy() async {
        let harness = FuelTestHarness()
        harness.account.meResult = .content(FuelTestData.meResponse, isStale: true)
        let model = makeModel(harness: harness)
        await model.load()
        await model.generate()
        #expect(harness.nutrition.generateWeekStarts.isEmpty)
    }

    @Test func offlineAtGenerateKeepsThePreferences() async {
        let harness = FuelTestHarness()
        let model = makeModel(harness: harness)
        await model.load()
        harness.account.freshResult = .offline
        await model.generate()
        #expect(harness.nutrition.generateWeekStarts.isEmpty)
        #expect(model.state == .preferences(FuelTestData.weekPreferences, isStale: true))
        #expect(model.checkMessage != nil)
        #expect(model.refreshFailure != nil)
    }

    @Test func changedPreferencesAreShownBeforeGenerating() async {
        let harness = FuelTestHarness()
        let model = makeModel(harness: harness)
        await model.load()
        let changed = MealPreferences(profile: FuelTestData.profile)
        harness.account.freshResult = .success(response(allergens: changed.allergens.union([.milk])))
        await model.generate()
        #expect(harness.nutrition.generateWeekStarts.isEmpty)
        guard case .preferences(let shown, false) = model.state else {
            Issue.record("Expected the new preferences")
            return
        }
        #expect(shown.allergens == [.peanuts, .milk])
        #expect(model.checkMessage != nil)
    }

    @Test func savedPreferencesReplaceTheShownOnes() async {
        let harness = FuelTestHarness()
        let model = makeModel(harness: harness)
        await model.load()
        model.applySaved(response(allergens: [.sesame]))
        guard case .preferences(let shown, false) = model.state else {
            Issue.record("Expected preferences")
            return
        }
        #expect(shown.allergensText == "Sesame")
    }

    @Test func noWeekFittingSaysWhatToRelax() async {
        let harness = FuelTestHarness()
        harness.jobs.results = [
            .success(FuelTestData.job(
                status: .failed,
                error: APIErrorDetail(code: .validationError, message: "Still failed validation")
            ))
        ]
        let model = makeModel(harness: harness)
        await model.load()
        await model.generate()
        guard case .error(.noWeekFits(let message)) = model.state else {
            Issue.record("Expected advice")
            return
        }
        #expect(message.contains("dislikes"))
        #expect(message.contains("Keep your allergies"))
    }

    @Test func reviewsTheProposalTheJobMadeNotAnOlderOne() async {
        let harness = FuelTestHarness()
        let newId = "01936c8e-1c2a-7000-8000-000000000077"
        harness.jobs.results = [
            .success(FuelTestData.job(status: .succeeded, result: .object(["proposalId": .string(newId)])))
        ]
        harness.proposals.proposalsResult = .content(
            ProposalListResponse(
                items: [FuelTestData.proposal(), FuelTestData.proposal(for: FuelTestData.mealPlan, id: newId)],
                nextCursor: nil
            ),
            isStale: false
        )
        let model = makeModel(harness: harness)
        await model.load()
        await model.generate()
        guard case .review(let review) = model.state else {
            Issue.record("Expected review state")
            return
        }
        #expect(review.proposalId == newId)
    }

    private func response(allergens: Set<Allergen>) -> MeResponse {
        var preferences = MealPreferences(profile: FuelTestData.profile)
        preferences.allergens = allergens
        let profile = FuelTestData.profile
        return MeResponse(
            user: FuelTestData.meResponse.user,
            profile: Profile(
                userId: profile.userId,
                displayName: profile.displayName,
                birthYear: profile.birthYear,
                sex: profile.sex,
                heightCm: profile.heightCm,
                weightKg: profile.weightKg,
                timeZone: profile.timeZone,
                locale: profile.locale,
                energyUnit: profile.energyUnit,
                dietary: preferences.dietary,
                householdSize: preferences.householdSize,
                weeklyGroceryBudgetCents: profile.weeklyGroceryBudgetCents
            )
        )
    }
}
