import Foundation
import Testing
@testable import Fuelstride
@testable import FuelstrideKit

@MainActor
@Suite struct FuelGenerateWeekReviewTests {
    private func makeModel(harness: FuelTestHarness) -> FuelGenerateWeekViewModel {
        FuelGenerateWeekViewModel(
            services: harness.services,
            today: FuelTestData.today,
            maxPolls: 3
        ) {}
    }

    private func makeReviewModel(
        harness: FuelTestHarness,
        onChanged: FuelChangeHandler? = nil
    ) -> FuelGenerateWeekViewModel {
        FuelGenerateWeekViewModel(
            services: harness.services,
            today: FuelTestData.today,
            maxPolls: 3,
            pollDelay: {},
            onChanged: onChanged,
            initialState: .review(FuelTestData.review())
        )
    }

@Test func acceptIsSubmittingThenAccepted() async {
        let harness = FuelTestHarness()
        let gate = FuelGate()
        harness.proposals.acceptGate = gate
        var changes = 0
        let model = makeReviewModel(harness: harness) { changes += 1 }
        let task = Task { await model.accept() }
        await gate.waitUntilEntered()
        #expect(model.state == .submitting(.accept, FuelTestData.review()))
        await gate.open()
        await task.value
        #expect(model.state == .accepted(FuelTestData.mealPlan))
        #expect(harness.proposals.acceptedIds == [FuelTestData.proposalId])
        #expect(changes == 1)
    }

    @Test func acceptFailureKeepsTheReviewAndRetries() async {
        let harness = FuelTestHarness()
        harness.proposals.acceptResult = .offline
        var changes = 0
        let model = makeReviewModel(harness: harness) { changes += 1 }
        await model.accept()
        #expect(model.state == .submissionFailed(.accept, FuelTestData.review(), .offline))
        #expect(changes == 0)

        harness.proposals.acceptResult = .success(FuelTestData.proposal(status: .accepted))
        await model.retrySubmission()
        #expect(model.state == .accepted(FuelTestData.mealPlan))
        #expect(changes == 1)
        #expect(harness.proposals.acceptedIds == [FuelTestData.proposalId, FuelTestData.proposalId])
    }

    @Test func acceptApiErrorKeepsTheReview() async {
        let harness = FuelTestHarness()
        harness.proposals.acceptResult = .failure(apiFailure(.conflict, "Proposal already used"))
        let model = makeReviewModel(harness: harness)
        await model.accept()
        #expect(
            model.state == .submissionFailed(.accept, FuelTestData.review(), .api("Proposal already used"))
        )
        model.returnToReview()
        #expect(model.state == .review(FuelTestData.review()))
    }

    @Test func rejectIsSubmittingThenRejected() async {
        let harness = FuelTestHarness()
        let gate = FuelGate()
        harness.proposals.rejectGate = gate
        var changes = 0
        let model = makeReviewModel(harness: harness) { changes += 1 }
        let task = Task { await model.reject() }
        await gate.waitUntilEntered()
        #expect(model.state == .submitting(.reject, FuelTestData.review()))
        await gate.open()
        await task.value
        #expect(model.state == .rejected)
        #expect(harness.proposals.rejectedIds == [FuelTestData.proposalId])
        #expect(harness.proposals.rejectBodies.first?.reason == nil)
        #expect(changes == 1)
    }

    @Test func rejectFailureKeepsTheReviewAndRetries() async {
        let harness = FuelTestHarness()
        harness.proposals.rejectResult = .offline
        var changes = 0
        let model = makeReviewModel(harness: harness) { changes += 1 }
        await model.reject()
        #expect(model.state == .submissionFailed(.reject, FuelTestData.review(), .offline))
        #expect(changes == 0)

        harness.proposals.rejectResult = .success(FuelTestData.proposal(status: .rejected))
        await model.retrySubmission()
        #expect(model.state == .rejected)
        #expect(changes == 1)
        #expect(harness.proposals.rejectedIds == [FuelTestData.proposalId, FuelTestData.proposalId])
    }

    @Test func rejectApiErrorKeepsTheReview() async {
        let harness = FuelTestHarness()
        harness.proposals.rejectResult = .failure(apiFailure(.internalError, "Reject failed"))
        let model = makeReviewModel(harness: harness)
        await model.reject()
        #expect(
            model.state == .submissionFailed(.reject, FuelTestData.review(), .api("Reject failed"))
        )
        model.returnToReview()
        #expect(model.state == .review(FuelTestData.review()))
    }

    @Test func startAgainReturnsToPreferencesAfterRejection() async {
        let harness = FuelTestHarness()
        harness.jobs.results = [.success(FuelTestData.job(status: .succeeded))]
        let model = makeModel(harness: harness)
        await model.load()
        await model.generate()
        await model.reject()
        #expect(model.state == .rejected)
        model.startAgain()
        guard case .preferences(let prefs, let isStale) = model.state else {
            Issue.record("Expected preferences state")
            return
        }
        #expect(prefs == FuelTestData.weekPreferences)
        #expect(!isStale)
    }

    @Test func retryReloadsPreferences() async {
        let harness = FuelTestHarness()
        harness.account.meResult = .error(.offline)
        let model = makeModel(harness: harness)
        await model.load()
        #expect(model.state == .error(.offline))
        harness.account.meResult = .content(FuelTestData.meResponse, isStale: false)
        await model.retry()
        guard case .preferences = model.state else {
            Issue.record("Expected preferences after retry")
            return
        }
    }
}
