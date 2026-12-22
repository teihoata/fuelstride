import Foundation
import Testing
@testable import Fuelstride
@testable import FuelstrideKit

@MainActor
@Suite struct FuelGenerateWeekViewModelTests {
    private func makeModel(
        harness: FuelTestHarness,
        today: String = FuelTestData.today,
        maxPolls: Int = 3,
        onChanged: FuelChangeHandler? = nil
    ) -> FuelGenerateWeekViewModel {
        FuelGenerateWeekViewModel(
            services: harness.services,
            today: today,
            maxPolls: maxPolls,
            pollDelay: {},
            onChanged: onChanged
        )
    }

    @Test func startsLoading() {
        let model = makeModel(harness: FuelTestHarness())
        #expect(model.state == .loading)
        #expect(!model.hasLoaded)
    }

    @Test func loadShowsPreferences() async {
        let harness = FuelTestHarness()
        let model = makeModel(harness: harness, today: "2026-12-23")
        await model.load()

        guard case .preferences(let prefs, let isStale) = model.state else {
            Issue.record("Expected preferences state")
            return
        }
        #expect(!isStale)
        #expect(prefs.weekStart == "2026-12-21")
        #expect(prefs.weekTitle == "Week of 21/12/2026")
        #expect(prefs.patternText == "Omnivore")
        #expect(prefs.allergensText == "Peanuts")
        #expect(prefs.dislikesText == "coriander")
        #expect(prefs.cookingSkillText == "Confident")
        #expect(prefs.weeknightText == "30 min")
        #expect(prefs.householdText == "2")
        #expect(harness.account.meCallCount == 1)
    }

    @Test func stalePreferencesAreMarked() async {
        let harness = FuelTestHarness()
        harness.account.meResult = .content(FuelTestData.meResponse, isStale: true)
        let model = makeModel(harness: harness)
        await model.load()
        guard case .preferences(_, let isStale) = model.state else {
            Issue.record("Expected preferences state")
            return
        }
        #expect(isStale)
    }

    @Test func loadEmptyAndErrors() async {
        let harness = FuelTestHarness()
        let model = makeModel(harness: harness)
        harness.account.meResult = .empty
        await model.load()
        #expect(model.state == .empty)

        harness.account.meResult = .error(.offline)
        await model.load()
        #expect(model.state == .error(.offline))

        harness.account.meResult = .error(.api(apiFailure(.internalError, "Profile down")))
        await model.load()
        #expect(model.state == .error(.api("Profile down")))
    }

    @Test func generateShowsReviewWithRecipeTitles() async {
        let harness = FuelTestHarness()
        harness.jobs.results = [
            .success(FuelTestData.job(status: .running)),
            .success(FuelTestData.job(status: .succeeded))
        ]
        let model = makeModel(harness: harness)
        await model.load()
        await model.generate()

        guard case .review(let review) = model.state else {
            Issue.record("Expected review state")
            return
        }
        #expect(harness.nutrition.generateWeekStarts == ["2026-12-21"])
        #expect(harness.jobs.polledIds == [FuelTestData.jobId, FuelTestData.jobId])
        #expect(harness.proposals.proposalQueries.first?.kind == .mealPlan)
        #expect(harness.proposals.proposalQueries.first?.status == .pending)
        #expect(review.proposalId == FuelTestData.proposalId)
        #expect(review.summary == "A balanced week with quick dinners.")
        #expect(review.weekTitle == "Week of 21/12/2026")
        #expect(review.days.map(\.dateText) == ["21/12/2026", "22/12/2026", "23/12/2026"])
        #expect(review.days.first?.meals.map(\.recipeTitle) == [
            "Overnight oats with berries", "Beans on toast"
        ])
        #expect(review.days.first?.meals.map(\.slotTitle) == ["Breakfast", "Lunch"])
        #expect(review.days.first?.meals.map(\.servingsText) == ["1 serving", "2 servings"])
        #expect(review.plan.id == FuelTestData.planId)
    }

    @Test func generatingStateIsVisibleWhileJobStarts() async {
        let harness = FuelTestHarness()
        let gate = FuelGate()
        harness.nutrition.generateGate = gate
        harness.jobs.results = [.success(FuelTestData.job(status: .succeeded))]
        let model = FuelGenerateWeekViewModel(
            services: harness.services,
            today: FuelTestData.today,
            maxPolls: 3,
            pollDelay: {},
            initialState: .preferences(FuelTestData.weekPreferences, isStale: false)
        )
        let task = Task { await model.generate() }
        await gate.waitUntilEntered()
        #expect(model.state == .generating(FuelTestData.weekPreferences))
        await gate.open()
        await task.value
        guard case .review = model.state else {
            Issue.record("Expected review state after the job finished")
            return
        }
    }

    @Test func generateOfflineAndApiErrors() async {
        let harness = FuelTestHarness()
        let model = makeModel(harness: harness)
        await model.load()
        harness.nutrition.generateResult = .offline
        await model.generate()
        #expect(model.state == .error(.offline))

        await model.load()
        harness.nutrition.generateResult = .failure(apiFailure(.consentRequired, "AI consent needed"))
        await model.generate()
        #expect(model.state == .error(.api("AI consent needed")))

        await model.load()
        harness.nutrition.generateResult = .failure(apiFailure(
            .featureUnavailable,
            "Meal-plan generation is not configured on this server."
        ))
        await model.generate()
        #expect(model.state == .error(.unavailable))
    }

    @Test func failedJobShowsItsMessage() async {
        let harness = FuelTestHarness()
        harness.jobs.results = [
            .success(FuelTestData.job(
                status: .failed,
                error: APIErrorDetail(code: .validationError, message: "Plan failed checks")
            ))
        ]
        let model = makeModel(harness: harness)
        await model.load()
        await model.generate()
        #expect(model.state == .error(.api("Plan failed checks")))
        #expect(harness.proposals.proposalQueries.isEmpty)

        await model.load()
        harness.jobs.results = [
            .success(FuelTestData.job(
                status: .failed,
                error: APIErrorDetail(code: .featureUnavailable, message: "Not configured")
            ))
        ]
        await model.generate()
        #expect(model.state == .error(.unavailable))
    }

    @Test func failedJobWithoutMessageHasFallback() async {
        let harness = FuelTestHarness()
        harness.jobs.results = [.success(FuelTestData.job(status: .failed))]
        let model = makeModel(harness: harness)
        await model.load()
        await model.generate()
        #expect(model.state == .error(.api("The meal plan could not be generated.")))
    }

    @Test func jobPollingTimesOut() async {
        let harness = FuelTestHarness()
        harness.jobs.results = [.success(FuelTestData.job(status: .running))]
        let model = makeModel(harness: harness, maxPolls: 2)
        await model.load()
        await model.generate()
        #expect(harness.jobs.polledIds.count == 2)
        #expect(model.state == .error(.api("The meal plan is still generating. Try again in a moment.")))
    }

    @Test func jobPollingOfflineAndApiErrors() async {
        let harness = FuelTestHarness()
        let model = makeModel(harness: harness)
        await model.load()
        harness.jobs.results = [.offline]
        await model.generate()
        #expect(model.state == .error(.offline))

        await model.load()
        harness.jobs.results = [.failure(apiFailure(.internalError, "Jobs down"))]
        await model.generate()
        #expect(model.state == .error(.api("Jobs down")))
    }

    @Test func finishedJobWithNoProposalIsEmpty() async {
        let harness = FuelTestHarness()
        let model = makeModel(harness: harness)
        await model.load()
        harness.proposals.proposalsResult = .empty
        await model.generate()
        #expect(model.state == .empty)

        await model.load()
        harness.proposals.proposalsResult = .content(
            ProposalListResponse(items: [], nextCursor: nil),
            isStale: false
        )
        await model.generate()
        #expect(model.state == .empty)
    }

    @Test func generatePicksTheProposalForTheRequestedWeek() async {
        let harness = FuelTestHarness()
        let otherPlan = MealPlan(
            id: "01936c8e-1c2a-7000-8000-000000000099",
            userId: FuelTestData.userId,
            weekStart: "2026-12-28",
            status: .proposed,
            days: FuelTestData.mealPlan.days
        )
        let otherProposal = FuelTestData.proposal(
            for: otherPlan,
            id: "01936c8e-1c2a-7000-8000-000000000015"
        )
        harness.proposals.proposalsResult = .content(
            ProposalListResponse(
                items: [otherProposal, FuelTestData.proposal()],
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
        #expect(review.proposalId == FuelTestData.proposalId)
        #expect(review.plan.weekStart == "2026-12-21")
    }

    @Test func generateWithoutProposalForTheRequestedWeekIsEmpty() async {
        let harness = FuelTestHarness()
        let otherPlan = MealPlan(
            id: "01936c8e-1c2a-7000-8000-000000000099",
            userId: FuelTestData.userId,
            weekStart: "2026-12-28",
            status: .proposed,
            days: FuelTestData.mealPlan.days
        )
        harness.proposals.proposalsResult = .content(
            ProposalListResponse(
                items: [FuelTestData.proposal(for: otherPlan)],
                nextCursor: nil
            ),
            isStale: false
        )
        let model = makeModel(harness: harness)
        await model.load()
        await model.generate()
        #expect(model.state == .empty)
    }

    @Test func unreadableProposalIsAnError() async {
        let harness = FuelTestHarness()
        let broken = Proposal(
            id: FuelTestData.proposalId,
            userId: FuelTestData.userId,
            kind: .mealPlan,
            payload: .string("not a plan"),
            summary: "Broken",
            status: .pending,
            createdBy: .generator
        )
        harness.proposals.proposalsResult = .content(
            ProposalListResponse(items: [broken], nextCursor: nil),
            isStale: false
        )
        let model = makeModel(harness: harness)
        await model.load()
        await model.generate()
        #expect(model.state == .error(.api("The meal plan proposal could not be read.")))
    }

    @Test func proposalRecipeFailureIsAnError() async {
        let harness = FuelTestHarness()
        harness.nutrition.recipeResults[FuelTestData.recipeId] = .error(.offline)
        let model = makeModel(harness: harness)
        await model.load()
        await model.generate()
        #expect(model.state == .error(.api("A recipe in the proposed week could not be loaded.")))
    }
}
