import Foundation
import FuelstrideKit
import Testing
@testable import Fuelstride

@MainActor
@Suite struct CoachLoadingAndGatingTests {
    @Test func loadsHistoryAndPendingProposals() async throws {
        let service = FakeCoachService()
        let thread = try makeThread()
        let detail = try makeThreadDetail(messages: [
            TestMessage(id: "m1", role: .user, content: "How should I taper?"),
            TestMessage(id: "m2", role: .assistant, content: "For race week, keep the easy runs short.")
        ])
        let proposal = try makeProposal()
        service.consentStates = [.content(try makeConsent(), isStale: false)]
        service.threadStates = [.content(try makeThreadPage([thread]), isStale: false)]
        service.selectedThreadStates = [.content(detail, isStale: false)]
        service.proposalStates = [.content(try makeProposalPage([proposal]), isStale: false)]
        let model = makeModel(service: service)

        await model.start()

        #expect(model.screen == .content)
        #expect(model.threadId == "t1")
        #expect(model.messages.count == 3)
        #expect(model.messages[0].text == "How should I taper?")
        #expect(model.messages[1].text == "For race week, keep the easy runs short.")
        #expect(model.messages[2].proposals.first?.proposal.id == "p1")
        #expect(!model.isStale)
        #expect(model.messages.first?.isStreaming == false)
    }

    @Test func emptyHistoryShowsEmptyStateWithoutCallingThreads() async throws {
        let service = FakeCoachService()
        service.consentStates = [.content(try makeConsent(), isStale: false)]
        service.threadStates = [.empty]
        service.proposalStates = [.empty]
        let model = makeModel(service: service)

        await model.start()

        #expect(model.screen == .empty)
        #expect(model.messages.isEmpty)
        #expect(model.threadId == nil)
    }

    @Test func noConsentShowsAiOffState() async throws {
        let service = FakeCoachService()
        service.consentStates = [.content(try makeConsent(aiProcessing: false), isStale: false)]
        let model = makeModel(service: service)

        await model.start()

        #expect(model.screen == .noConsent)
        #expect(service.threadsCallCount == 0)
        #expect(!model.isComposing)
        #expect(!model.canSend)
    }

    @Test func consentRequiredOnThreadsShowsAiOffState() async throws {
        let service = FakeCoachService()
        service.consentStates = [.content(try makeConsent(), isStale: false)]
        service.threadStates = [.error(.api(APIError(
            code: .consentRequired,
            message: "Turn on AI processing first"
        )))]
        let model = makeModel(service: service)

        await model.start()

        #expect(model.screen == .noConsent)
    }

    @Test func featureUnavailableOnConsentShowsServerOffState() async throws {
        let service = FakeCoachService()
        service.consentStates = [.error(.api(APIError(
            code: .featureUnavailable,
            message: "AI is not configured"
        )))]
        let model = makeModel(service: service)

        await model.start()

        #expect(model.screen == .serverUnavailable)
        #expect(service.threadsCallCount == 0)
    }

    @Test func featureUnavailableOnThreadsShowsServerOffState() async throws {
        let service = FakeCoachService()
        service.consentStates = [.content(try makeConsent(), isStale: false)]
        service.threadStates = [.error(.api(APIError(
            code: .featureUnavailable,
            message: "AI is not configured"
        )))]
        let model = makeModel(service: service)

        await model.start()

        #expect(model.screen == .serverUnavailable)
    }

    @Test func offlineWithoutCacheShowsOfflineError() async throws {
        let service = FakeCoachService()
        service.consentStates = [.content(try makeConsent(), isStale: false)]
        service.threadStates = [.error(.offline)]
        let model = makeModel(service: service)

        await model.start()

        #expect(model.screen == .error(.offline))
    }

    @Test func staleDeadThreadDoesNotBlockFreshEmptyList() async throws {
        let service = FakeCoachService()
        let deadThread = try makeThread(id: "dead-thread")
        service.consentStates = [.content(try makeConsent(), isStale: false)]
        service.threadStates = [
            .content(try makeThreadPage([deadThread]), isStale: true),
            .empty
        ]
        service.selectedThreadStates = [.error(.api(APIError(
            code: .notFound,
            message: "Thread not found"
        )))]
        service.proposalStates = [.empty]
        let model = makeModel(service: service)

        await model.start()

        #expect(model.screen == .empty)
        #expect(model.messages.isEmpty)
        #expect(model.threadId == nil)
    }

    @Test func staleDeadThreadIsReplacedByFreshThread() async throws {
        let service = FakeCoachService()
        let deadThread = try makeThread(id: "dead-thread")
        let freshThread = try makeThread(id: "fresh-thread")
        service.consentStates = [.content(try makeConsent(), isStale: false)]
        service.threadStates = [
            .content(try makeThreadPage([deadThread]), isStale: true),
            .content(try makeThreadPage([freshThread]), isStale: false)
        ]
        service.selectedThreadResponses = [
            [.error(.api(APIError(code: .notFound, message: "Thread not found")))],
            [.content(
                try makeThreadDetail(id: "fresh-thread", messages: [
                    TestMessage(id: "m1", role: .assistant, content: "Fresh reply")
                ]),
                isStale: false
            )]
        ]
        service.proposalStates = [.empty]
        let model = makeModel(service: service)

        await model.start()

        #expect(model.screen == .content)
        #expect(model.threadId == "fresh-thread")
        #expect(model.messages.first?.text == "Fresh reply")
    }

    @Test func savedConversationThatCannotRefreshSaysSo() async throws {
        let service = FakeCoachService()
        let thread = try makeThread()
        let detail = try makeThreadDetail(messages: [
            TestMessage(id: "m1", role: .assistant, content: "Saved reply")
        ])
        service.consentStates = [.content(try makeConsent(), isStale: false)]
        service.threadStates = [.content(try makeThreadPage([thread]), isStale: true), .refreshFailed(.offline)]
        service.selectedThreadStates = [.content(detail, isStale: true)]
        service.proposalStates = [.error(.offline)]
        let model = makeModel(service: service)

        await model.start()

        #expect(model.screen == .content)
        #expect(model.isStale)
        #expect(model.refreshFailure == .offline)
        #expect(model.messages.first?.text == "Saved reply")
    }

    @Test func createThreadFeatureUnavailableShowsGateAndKeepsInput() async throws {
        let service = FakeCoachService()
        service.consentStates = [.content(try makeConsent(), isStale: false)]
        service.threadStates = [.empty]
        service.proposalStates = [.empty]
        service.createThreadResult = .failure(APIError(
            code: .featureUnavailable,
            message: "AI is not configured"
        ))
        let model = makeModel(service: service)
        await model.start()
        model.input = "Hello"

        await model.send()

        #expect(model.screen == .serverUnavailable)
        #expect(model.input == "Hello")
        #expect(model.messages.isEmpty)
    }

    @Test func createThreadOfflineKeepsInputAndShowsComposerError() async throws {
        let service = FakeCoachService()
        service.consentStates = [.content(try makeConsent(), isStale: false)]
        service.threadStates = [.empty]
        service.proposalStates = [.empty]
        service.createThreadResult = .offline
        let model = makeModel(service: service)
        await model.start()
        model.input = "Hello"

        await model.send()

        #expect(model.screen == .empty)
        #expect(model.input == "Hello")
        #expect(model.composerError == "You're offline. Connect to the internet to send a message.")
        #expect(service.streamCallCount == 0)
    }
}

@MainActor
@Suite struct CoachProposalTests {
    @Test func acceptingAndRejectingProposalsUpdatesCards() async throws {
        let service = FakeCoachService()
        let pending = try makeProposal(id: "p1")
        let second = try makeProposal(id: "p2", summary: "Swap Wednesday dinner to pasta.")
        let accepted = try makeProposal(id: "p1", status: "accepted")
        let rejected = try makeProposal(id: "p2", status: "rejected")
        service.acceptResult = .success(accepted)
        service.rejectResult = .success(rejected)
        let model = try await makeLoadedConversationModel(
            service: service,
            proposals: [pending, second]
        )

        await model.acceptProposal(id: "p1")
        await model.rejectProposal(id: "p2")

        #expect(service.acceptedIDs == ["p1"])
        #expect(service.rejectedIDs == ["p2"])
        let cards = model.messages.flatMap(\.proposals)
        #expect(cards.first { $0.id == "p1" }?.proposal.status == .accepted)
        #expect(cards.first { $0.id == "p2" }?.proposal.status == .rejected)
        #expect(cards.allSatisfy { !$0.isBusy && $0.errorMessage == nil })
    }

    @Test func proposalOfflineFailureShowsCardError() async throws {
        let service = FakeCoachService()
        let pending = try makeProposal(id: "p1")
        service.acceptResult = .offline
        let model = try await makeLoadedConversationModel(
            service: service,
            proposals: [pending]
        )

        await model.acceptProposal(id: "p1")

        let card = model.messages.flatMap(\.proposals).first
        #expect(card?.proposal.status == .pending)
        #expect(card?.isBusy == false)
        #expect(card?.errorMessage == "You're offline. Connect to the internet to respond.")
    }

    @Test func proposalFailureMessageIsShownOnCard() async throws {
        let service = FakeCoachService()
        let pending = try makeProposal(id: "p1")
        service.rejectResult = .failure(APIError(
            code: .notFound,
            message: "That proposal no longer exists."
        ))
        let model = try await makeLoadedConversationModel(
            service: service,
            proposals: [pending]
        )

        await model.rejectProposal(id: "p1")

        let card = model.messages.flatMap(\.proposals).first
        #expect(card?.proposal.status == .pending)
        #expect(card?.isBusy == false)
        #expect(card?.errorMessage == "That proposal no longer exists.")
    }

    @Test func proposalConsentRequiredShowsAiOffState() async throws {
        let service = FakeCoachService()
        let pending = try makeProposal(id: "p1")
        service.acceptResult = .failure(APIError(
            code: .consentRequired,
            message: "Turn on AI processing first"
        ))
        let model = try await makeLoadedConversationModel(
            service: service,
            proposals: [pending]
        )

        await model.acceptProposal(id: "p1")

        #expect(model.screen == .noConsent)
        let card = model.messages.flatMap(\.proposals).first
        #expect(card?.isBusy == false)
    }

    @Test func streamedProposalIsShownInlineAndDeduplicated() async throws {
        let service = FakeCoachService()
        let proposal = try makeProposal(id: "p1")
        let model = try await makeLoadedConversationModel(service: service)
        service.streamScripts = [{
            eventStream([
                .textDelta(delta: "Here is a change."),
                .proposal(proposal),
                .proposal(proposal),
                .done(messageId: "m9")
            ])
        }]
        model.input = "Change my plan"

        await model.send()

        #expect(service.streamCallCount == 1)
        let assistant = model.messages.last
        #expect(assistant?.text == "Here is a change.")
        #expect(assistant?.proposals.count == 1)
        #expect(assistant?.proposals.first?.proposal.id == "p1")
        #expect(assistant?.isStreaming == false)
    }
}
