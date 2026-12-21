import Foundation
import FuelstrideKit
import Testing
@testable import Fuelstride

final class PlanStateRecorder: @unchecked Sendable {
    private let lock = NSLock()
    private var messages: [String] = []

    func append(_ message: String) {
        lock.lock()
        messages.append(message)
        lock.unlock()
    }

    var values: [String] {
        lock.lock()
        defer { lock.unlock() }
        return messages
    }
}

@MainActor
@Suite struct PlanGenerationViewModelTests {
    private func planPayload() throws -> String {
        let data = try JSONEncoder().encode(try TestFixtures.plan())
        return String(bytes: data, encoding: .utf8) ?? "{}"
    }

    private func acceptedJob() throws -> APIResult<JobAcceptedResponse> {
        .success(try TestFixtures.decode(JobAcceptedResponse.self, from: "{\"jobId\": \"job-1\"}"))
    }

    private func modelWithGoal(
        _ service: FakeTrainService,
        maxPollAttempts: Int = 5
    ) async throws -> PlanGenerationViewModel {
        let goals = try TestTrainFixtures.goals()
        service.goalsStream = TestFixtures.stream([.loading, .content(goals, isStale: false)])
        let model = PlanGenerationViewModel(service: service, maxPollAttempts: maxPollAttempts) {}
        await model.loadIfNeeded()
        return model
    }

    private func modelReviewing(
        _ service: FakeTrainService,
        proposal: Proposal
    ) async -> PlanGenerationViewModel {
        let model = PlanGenerationViewModel(
            service: service,
            initialProposal: proposal,
            maxPollAttempts: 3
        ) {}
        await model.loadIfNeeded()
        return model
    }

    @Test func startsInLoadingState() {
        let model = PlanGenerationViewModel(service: FakeTrainService())
        #expect(model.state == .loading)
    }

    @Test func goalSummaryFormatsTheActiveGoal() async throws {
        let model = try await modelWithGoal(FakeTrainService())
        guard case .goal(let goal) = model.state else {
            Issue.record("Expected goal state")
            return
        }
        #expect(goal.id == "goal-1")
        #expect(goal.title == "Auckland Half Marathon")
        #expect(goal.kindLabel == "Event")
        #expect(goal.sportLabel == "Run")
        #expect(goal.targetDateText == "18/04/2027")
        #expect(goal.availabilityText == "4 days a week · 45 to 90 min each")
        #expect(goal.constraints == ["No running on Mondays"])
    }

    @Test func emptyWhenThereAreNoGoals() async {
        let service = FakeTrainService()
        let empty = GoalListResponse(items: [], nextCursor: nil)
        service.goalsStream = TestFixtures.stream([.content(empty, isStale: false)])
        let model = PlanGenerationViewModel(service: service)
        await model.loadIfNeeded()
        #expect(model.state == .empty)
    }

    @Test func offlineErrorLoadingGoals() async {
        let service = FakeTrainService()
        service.goalsStream = TestFixtures.stream([.error(.offline)])
        let model = PlanGenerationViewModel(service: service)
        await model.loadIfNeeded()
        #expect(model.state == .error(.offline))
    }

    @Test func apiErrorLoadingGoals() async {
        let service = FakeTrainService()
        let error = APIError(code: .internalError, message: "Server is unavailable")
        service.goalsStream = TestFixtures.stream([.error(.api(error))])
        let model = PlanGenerationViewModel(service: service)
        await model.loadIfNeeded()
        #expect(model.state == .error(.api(error)))
    }

    @Test func existingProposalOpensReview() async throws {
        let proposal = try TestFixtures.proposal(payload: try planPayload())
        let model = await modelReviewing(FakeTrainService(), proposal: proposal)
        guard case .review(let review) = model.state else {
            Issue.record("Expected review state")
            return
        }
        #expect(review.proposalId == "proposal-1")
        #expect(review.summary == "A four-week threshold block with a cutback week.")
        #expect(review.rationale == "A progressive four-week build with a cutback every fourth week.")
        #expect(review.weeks.count == 1)
        #expect(review.weeks.first?.title == "Week 1 · Base building")
        #expect(review.weeks.first?.days.first?.title == "Threshold intervals")
    }

    @Test func badProposalPayloadShowsError() async throws {
        let proposal = try TestFixtures.proposal(payload: "{}")
        let model = await modelReviewing(FakeTrainService(), proposal: proposal)
        guard case .error(.api(let error)) = model.state else {
            Issue.record("Expected error state")
            return
        }
        #expect(error.message == "The plan proposal could not be read.")
    }

    @Test func generateReportsProgressThenReviewsProposal() async throws {
        let service = FakeTrainService()
        service.generateResult = try acceptedJob()
        service.jobResponses = [
            .success(try TestTrainFixtures.job(status: "queued")),
            .success(try TestTrainFixtures.job(status: "running")),
            .success(try TestTrainFixtures.job(status: "succeeded"))
        ]
        let proposal = try TestFixtures.proposal(payload: try planPayload())
        service.proposalsStream = TestFixtures.stream([
            .content(TestFixtures.proposalsPage([proposal]), isStale: false)
        ])
        let model = try await modelWithGoal(service)
        let recorder = PlanStateRecorder()
        service.onJob = {
            await MainActor.run {
                if case .generating(let message) = model.state {
                    recorder.append(message)
                }
            }
        }
        await model.generate()
        #expect(recorder.values == [
            "Asking for a new plan…",
            "Waiting to start your plan…",
            "Building your plan…"
        ])
        #expect(service.generatedGoalIds == ["goal-1"])
        #expect(service.jobIds == ["job-1", "job-1", "job-1"])
        guard case .review(let review) = model.state else {
            Issue.record("Expected review state")
            return
        }
        #expect(review.proposalId == "proposal-1")
        #expect(service.proposalQueries.last?.kind == .trainingPlan)
        #expect(service.proposalQueries.last?.status == .pending)
    }

    @Test func generationPicksNewestMatchingPendingProposal() async throws {
        let service = FakeTrainService()
        service.generateResult = try acceptedJob()
        service.jobResponses = [.success(try TestTrainFixtures.job(status: "succeeded"))]
        let payload = try planPayload()
        let otherPayload = payload.replacingOccurrences(
            of: "\"goalId\":\"goal-1\"",
            with: "\"goalId\":\"goal-2\""
        )
        #expect(otherPayload != payload)
        let older = try TestFixtures.proposal(
            id: "01936c8e-1c2a-7000-8000-000000000001",
            summary: "Older plan",
            payload: payload
        )
        let otherGoal = try TestFixtures.proposal(
            id: "01936c8e-1c2a-7000-8000-000000000099",
            summary: "Other goal plan",
            payload: otherPayload
        )
        let newer = try TestFixtures.proposal(
            id: "01936c8e-1c2a-7000-8000-000000000050",
            summary: "Matching plan",
            payload: payload
        )
        service.proposalsStream = TestFixtures.stream([
            .content(TestFixtures.proposalsPage([older, otherGoal, newer]), isStale: false)
        ])
        let model = try await modelWithGoal(service)
        await model.generate()
        guard case .review(let review) = model.state else {
            Issue.record("Expected review state")
            return
        }
        #expect(review.proposalId == "01936c8e-1c2a-7000-8000-000000000050")
        #expect(review.summary == "Matching plan")
    }

    @Test func generateOfflineShowsOfflineError() async throws {
        let service = FakeTrainService()
        service.generateResult = .offline
        let model = try await modelWithGoal(service)
        await model.generate()
        #expect(model.state == .error(.offline))
    }

    @Test func generateFailureShowsAPIError() async throws {
        let service = FakeTrainService()
        let error = APIError(code: .featureUnavailable, message: "AI features are off")
        service.generateResult = .failure(error)
        let model = try await modelWithGoal(service)
        await model.generate()
        #expect(model.state == .error(.api(error)))
    }

    @Test func failedJobShowsItsMessage() async throws {
        let service = FakeTrainService()
        service.generateResult = try acceptedJob()
        let failedJob = try TestTrainFixtures.job(status: "failed", errorMessage: "Validation failed")
        service.jobResponses = [.success(failedJob)]
        let model = try await modelWithGoal(service)
        await model.generate()
        guard case .error(.api(let error)) = model.state else {
            Issue.record("Expected error state")
            return
        }
        #expect(error.message == "Validation failed")
    }

    @Test func offlineJobShowsOfflineError() async throws {
        let service = FakeTrainService()
        service.generateResult = try acceptedJob()
        service.jobResponses = [.offline]
        let model = try await modelWithGoal(service)
        await model.generate()
        #expect(model.state == .error(.offline))
    }

    @Test func jobTimeoutShowsError() async throws {
        let service = FakeTrainService()
        service.generateResult = try acceptedJob()
        service.jobResponses = [
            .success(try TestTrainFixtures.job(status: "running")),
            .success(try TestTrainFixtures.job(status: "running"))
        ]
        let model = try await modelWithGoal(service, maxPollAttempts: 2)
        await model.generate()
        guard case .error(.api(let error)) = model.state else {
            Issue.record("Expected error state")
            return
        }
        #expect(error.code == .upstreamError)
        #expect(error.message.contains("taking too long"))
    }

    @Test func succeededJobWithoutProposalShowsError() async throws {
        let service = FakeTrainService()
        service.generateResult = try acceptedJob()
        service.jobResponses = [.success(try TestTrainFixtures.job(status: "succeeded"))]
        service.proposalsStream = TestFixtures.stream([.empty])
        let model = try await modelWithGoal(service)
        await model.generate()
        guard case .error(.api(let error)) = model.state else {
            Issue.record("Expected error state")
            return
        }
        #expect(error.message == "No plan proposal was created.")
    }

    @Test func acceptProposalShowsAcceptedState() async throws {
        let service = FakeTrainService()
        let accepted = try TestFixtures.proposal(status: "accepted", payload: try planPayload())
        service.acceptResult = .success(accepted)
        let proposal = try TestFixtures.proposal(payload: try planPayload())
        let model = await modelReviewing(service, proposal: proposal)
        await model.accept()
        #expect(service.acceptedIds == ["proposal-1"])
        #expect(model.state == .accepted("Your new plan is active."))
        #expect(model.didDecide)
    }

    @Test func rejectProposalShowsRejectedState() async throws {
        let service = FakeTrainService()
        let rejected = try TestFixtures.proposal(status: "rejected", payload: try planPayload())
        service.rejectResult = .success(rejected)
        let proposal = try TestFixtures.proposal(payload: try planPayload())
        let model = await modelReviewing(service, proposal: proposal)
        await model.reject()
        #expect(service.rejectedIds == ["proposal-1"])
        #expect(model.state == .rejected("Proposal rejected. Your current plan is unchanged."))
        #expect(model.didDecide)
    }

    @Test func acceptOfflineKeepsReviewAndShowsError() async throws {
        let service = FakeTrainService()
        service.acceptResult = .offline
        let proposal = try TestFixtures.proposal(payload: try planPayload())
        let model = await modelReviewing(service, proposal: proposal)
        await model.accept()
        guard case .review = model.state else {
            Issue.record("Expected review state to remain")
            return
        }
        #expect(model.actionError?.contains("offline") == true)
        #expect(!model.didDecide)
    }

    @Test func rejectFailureKeepsReviewAndShowsError() async throws {
        let service = FakeTrainService()
        service.rejectResult = .failure(APIError(code: .internalError, message: "Could not save"))
        let proposal = try TestFixtures.proposal(payload: try planPayload())
        let model = await modelReviewing(service, proposal: proposal)
        await model.reject()
        guard case .review = model.state else {
            Issue.record("Expected review state to remain")
            return
        }
        #expect(model.actionError == "Could not reject the proposal: Could not save")
        #expect(!model.didDecide)
    }
}
