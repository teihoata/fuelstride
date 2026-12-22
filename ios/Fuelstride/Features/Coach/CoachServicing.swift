import Foundation
import FuelstrideKit

/// The Coach screen's data boundary. The live implementation wraps the
/// repositories; tests inject a fake.
@MainActor
protocol CoachEngineServicing: CoachServicing {
    func aiSettings() async -> APIResult<AiSettingsResponse>
}

@MainActor
protocol CoachServicing {
    func threads() -> AsyncStream<Loadable<CoachThreadListResponse>>
    func thread(id: String) -> AsyncStream<Loadable<CoachThreadDetail>>
    func pendingProposals() -> AsyncStream<Loadable<ProposalListResponse>>
    func consent() -> AsyncStream<Loadable<Consent>>
    func createThread(_ body: CoachThreadCreateBody) async -> APIResult<CoachThread>
    func sendMessage(threadId: String, content: String) -> AsyncThrowingStream<CoachStreamEvent, Error>
    func acceptProposal(id: String) async -> APIResult<Proposal>
    func rejectProposal(id: String) async -> APIResult<Proposal>
}
