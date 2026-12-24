import FuelstrideDesign
import FuelstrideKit
import Observation
import SwiftUI

/// Every Coach screen state, used by previews and rendered tests.
enum CoachPreviewState: String, CaseIterable, Sendable {
    case loading
    case empty
    case conversation
    case streamingWithTool
    case proposalPending
    case proposalAccepted
    case streamError
    case offline
    case noConsent
    case serverUnavailable
    case loadError
    case onDeviceEmpty
    case onDeviceConversation
    case onDeviceStreaming
    case onDeviceFailed
    case onDeviceRestarted
    case onDeviceCannotDo
    case modelNotAvailable
    case modelDownloading
    case appleIntelligenceOff
}

/// A preview of one Coach screen state in a chosen scheme and text size.
struct CoachPreviewScreen: View {
    let state: CoachPreviewState
    let mode: PreviewMode
    @State private var model: CoachViewModel
    @State private var onDeviceModel: OnDeviceCoachConversationModel

    @MainActor
    init(state: CoachPreviewState, mode: PreviewMode) {
        self.state = state
        self.mode = mode
        _model = State(initialValue: CoachPreviewModelFactory.make(state))
        _onDeviceModel = State(initialValue: OnDeviceCoachPreviewFactory.make(state))
    }

    var body: some View {
        NavigationStack {
            content
                .navigationTitle("Coach")
        }
        .fuelstrideScheme(mode.scheme)
        .dynamicTypeSize(mode.dynamicTypeSize)
    }

    @ViewBuilder
    private var content: some View {
        switch state {
        case .onDeviceEmpty, .onDeviceConversation, .onDeviceStreaming,
             .onDeviceFailed, .onDeviceRestarted, .onDeviceCannotDo:
            OnDeviceCoachScreen(model: onDeviceModel)
        case .modelNotAvailable:
            OnDeviceCoachUnavailableScreen(
                availability: .deviceNotEligible,
                onConnectAI: {},
                onRetry: {}
            )
        case .modelDownloading:
            OnDeviceCoachUnavailableScreen(
                availability: .modelNotReady,
                onConnectAI: {},
                onRetry: {}
            )
        case .appleIntelligenceOff:
            OnDeviceCoachUnavailableScreen(
                availability: .appleIntelligenceOff,
                onConnectAI: {},
                onRetry: {}
            )
        default:
            CoachContentView(model: model)
        }
    }
}

@MainActor
private final class CoachPreviewService: CoachServicing {
    func threads() -> AsyncStream<Loadable<CoachThreadListResponse>> {
        AsyncStream { continuation in continuation.finish() }
    }

    func thread(id: String) -> AsyncStream<Loadable<CoachThreadDetail>> {
        AsyncStream { continuation in continuation.finish() }
    }

    func pendingProposals() -> AsyncStream<Loadable<ProposalListResponse>> {
        AsyncStream { continuation in continuation.finish() }
    }

    func consent() -> AsyncStream<Loadable<Consent>> {
        AsyncStream { continuation in continuation.finish() }
    }

    func createThread(_ body: CoachThreadCreateBody) async -> APIResult<CoachThread> {
        .offline
    }

    func sendMessage(threadId: String, content: String) -> AsyncThrowingStream<CoachStreamEvent, Error> {
        AsyncThrowingStream { continuation in continuation.finish() }
    }

    func acceptProposal(id: String) async -> APIResult<Proposal> {
        .offline
    }

    func rejectProposal(id: String) async -> APIResult<Proposal> {
        .offline
    }
}

@MainActor
enum CoachPreviewModelFactory {
    // swiftlint:disable:next cyclomatic_complexity
    // swiftlint:disable:next cyclomatic_complexity
    static func make(_ state: CoachPreviewState) -> CoachViewModel {
        let model = CoachViewModel(service: CoachPreviewService(), reconnectDelay: .zero) { _ in }
        model.engineEyebrow = "Gemini"
        switch state {
        case .loading:
            model.screen = .loading
        case .empty:
            model.screen = .empty
        case .conversation:
            model.screen = .content
            model.messages = history()
        case .streamingWithTool:
            model.screen = .content
            model.messages = streamingMessages()
        case .proposalPending:
            model.screen = .content
            model.messages = proposalMessages(status: "pending")
        case .proposalAccepted:
            model.screen = .content
            model.messages = proposalMessages(status: "accepted")
        case .streamError:
            model.screen = .content
            model.messages = streamErrorMessages()
        case .offline:
            model.screen = .content
            model.isStale = true
            model.refreshes = RefreshTracker(failure: .offline)
            model.messages = history()
        case .noConsent:
            model.screen = .noConsent
        case .serverUnavailable:
            model.screen = .serverUnavailable
        case .loadError:
            model.screen = .error(.message("The coach could not load your conversation."))
        case .onDeviceEmpty, .onDeviceConversation, .onDeviceStreaming, .onDeviceFailed,
             .onDeviceRestarted, .onDeviceCannotDo, .modelNotAvailable, .modelDownloading,
             .appleIntelligenceOff:
            model.screen = .empty
        }
        return model
    }

    private static func history() -> [CoachMessageItem] {
        [
            CoachMessageItem(
                id: "user-1",
                role: .user,
                text: "How should I taper for race week?"
            ),
            CoachMessageItem(
                id: "assistant-1",
                role: .assistant,
                text: "Keep the easy runs short, drop the long run and sleep well. "
                    + "Your threshold work is already done."
            )
        ]
    }

    private static func streamingMessages() -> [CoachMessageItem] {
        [
            CoachMessageItem(
                id: "user-2",
                role: .user,
                text: "How has my training load looked lately?"
            ),
            CoachMessageItem(
                id: "assistant-2",
                role: .assistant,
                text: "Your load has risen steadily over the last",
                toolActivities: [
                    CoachToolActivity(
                        id: "tool-0",
                        tool: "get_training_summary",
                        label: "Looking at your last 4 weeks",
                        status: .completed
                    ),
                    CoachToolActivity(
                        id: "tool-1",
                        tool: "get_active_plan",
                        label: "Reading your active plan",
                        status: .started
                    )
                ],
                isStreaming: true
            )
        ]
    }

    private static func proposalMessages(status: String) -> [CoachMessageItem] {
        var messages = history()
        guard let proposal = proposal(status: status) else { return messages }
        messages.append(CoachMessageItem(
            id: "assistant-2",
            role: .assistant,
            text: "Here is a lighter race week for you to review.",
            proposals: [CoachProposalItem(proposal: proposal)]
        ))
        return messages
    }

    private static func streamErrorMessages() -> [CoachMessageItem] {
        [
            CoachMessageItem(
                id: "user-3",
                role: .user,
                text: "What should I eat before my long run?"
            ),
            CoachMessageItem(
                id: "assistant-3",
                role: .assistant,
                text: "Aim for a familiar meal with mostly carbohydrate",
                isStreaming: false,
                errorMessage: "The coach stopped replying. Try again.",
                canRetry: true
            )
        ]
    }

    private static func proposal(status: String) -> Proposal? {
        let json = """
        {
          "id": "01936c8e-1c2a-7000-8000-000000000014",
          "userId": "01936c8e-1c2a-7000-8000-000000000001",
          "kind": "training_plan",
          "payload": {
            "id": "01936c8e-1c2a-7000-8000-000000000006",
            "title": "Race week"
          },
          "summary": "A four-week threshold block with a cutback week.",
          "status": "\(status)",
          "createdBy": "coach"
        }
        """
        return try? StrictJSONDecoder().decode(Proposal.self, from: Data(json.utf8))
    }
}

private struct CoachPreviewCard: View {
    let state: CoachPreviewState
    let mode: PreviewMode

    var body: some View {
        CoachPreviewScreen(state: state, mode: mode)
    }
}

#Preview("Coach · Loading · Light") { CoachPreviewCard(state: .loading, mode: .light) }
#Preview("Coach · Loading · Dark") { CoachPreviewCard(state: .loading, mode: .dark) }

#Preview("Coach · Empty · Light") { CoachPreviewCard(state: .empty, mode: .light) }
#Preview("Coach · Empty · Dark") { CoachPreviewCard(state: .empty, mode: .dark) }

#Preview("Coach · Conversation · Light") { CoachPreviewCard(state: .conversation, mode: .light) }
#Preview("Coach · Conversation · Dark") { CoachPreviewCard(state: .conversation, mode: .dark) }
#Preview("Coach · Conversation · Largest text") {
    CoachPreviewCard(state: .conversation, mode: .largestText)
}

#Preview("Coach · Streaming with tool · Light") {
    CoachPreviewCard(state: .streamingWithTool, mode: .light)
}
#Preview("Coach · Streaming with tool · Dark") {
    CoachPreviewCard(state: .streamingWithTool, mode: .dark)
}

#Preview("Coach · Proposal pending · Light") {
    CoachPreviewCard(state: .proposalPending, mode: .light)
}
#Preview("Coach · Proposal pending · Dark") {
    CoachPreviewCard(state: .proposalPending, mode: .dark)
}
#Preview("Coach · Proposal accepted · Light") {
    CoachPreviewCard(state: .proposalAccepted, mode: .light)
}

#Preview("Coach · Stream error · Light") { CoachPreviewCard(state: .streamError, mode: .light) }
#Preview("Coach · Stream error · Dark") { CoachPreviewCard(state: .streamError, mode: .dark) }

#Preview("Coach · Offline · Light") { CoachPreviewCard(state: .offline, mode: .light) }
#Preview("Coach · Offline · Dark") { CoachPreviewCard(state: .offline, mode: .dark) }

#Preview("Coach · AI off · Light") { CoachPreviewCard(state: .noConsent, mode: .light) }
#Preview("Coach · AI off · Dark") { CoachPreviewCard(state: .noConsent, mode: .dark) }
#Preview("Coach · AI off · Largest text") {
    CoachPreviewCard(state: .noConsent, mode: .largestText)
}

#Preview("Coach · Server unavailable · Light") {
    CoachPreviewCard(state: .serverUnavailable, mode: .light)
}
#Preview("Coach · Server unavailable · Dark") {
    CoachPreviewCard(state: .serverUnavailable, mode: .dark)
}

#Preview("Coach · Load error · Light") { CoachPreviewCard(state: .loadError, mode: .light) }
#Preview("Coach · Load error · Dark") { CoachPreviewCard(state: .loadError, mode: .dark) }

#Preview("Coach · Gallery") {
    PreviewFrame(.light) {
        VStack(alignment: .leading, spacing: GeneratedTokens.Spacing.sm) {
            Text("Every Coach state has a preview above.", role: .bodyMedium)
        }
    }
}
