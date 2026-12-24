import Foundation
import FuelstrideKit
import Observation

/// The load failure a screen shows when there is no saved conversation.
enum CoachErrorState: Equatable, Sendable {
    case offline
    case message(String)
}

/// The top-level state of the Coach screen.
enum CoachScreenState: Equatable, Sendable {
    case loading
    case noConsent
    case serverUnavailable
    case error(CoachErrorState)
    case empty
    case content
}

/// One tool the coach used while composing a reply.
struct CoachToolActivity: Equatable, Identifiable, Sendable {
    let id: String
    let tool: String
    var label: String
    var status: ToolActivityStatus
}

/// A proposal shown inline in the conversation.
struct CoachProposalItem: Equatable, Identifiable, Sendable {
    var proposal: Proposal
    var isBusy: Bool = false
    var errorMessage: String?

    var id: String { proposal.id }
}

/// One message in the visible conversation, including local stream state.
struct CoachMessageItem: Equatable, Identifiable, Sendable {
    let id: String
    let role: CoachMessageRole
    var text: String
    var toolActivities: [CoachToolActivity] = []
    var proposals: [CoachProposalItem] = []
    var isStreaming: Bool = false
    var errorMessage: String?
    var canRetry: Bool = false

    init(
        id: String,
        role: CoachMessageRole,
        text: String,
        toolActivities: [CoachToolActivity] = [],
        proposals: [CoachProposalItem] = [],
        isStreaming: Bool = false,
        errorMessage: String? = nil,
        canRetry: Bool = false
    ) {
        self.id = id
        self.role = role
        self.text = text
        self.toolActivities = toolActivities
        self.proposals = proposals
        self.isStreaming = isStreaming
        self.errorMessage = errorMessage
        self.canRetry = canRetry
    }

    init(message: CoachMessage) {
        self.init(id: message.id, role: message.role, text: message.content)
    }
}

/// Drives the Coach screen: history, streamed replies with reconnect, tool
/// activity, proposals and the AI-off gates.
@MainActor
@Observable
final class CoachViewModel {
    let service: CoachServicing
    let maxReconnects: Int
    let reconnectDelay: Duration
    let sleep: @Sendable (Duration) async -> Void

    var screen: CoachScreenState = .loading
    var messages: [CoachMessageItem] = []
    var input: String = ""
    var isSending = false
    var isReconnecting = false
    var isStale = false
    var refreshes = RefreshTracker()
    var composerError: String?
    var threadId: String?
    var hasStarted = false
    var draftBaselines: [String: Set<String>] = [:]
    /// The eyebrow naming the engine answering (the provider's name).
    var engineEyebrow: String = CoachCopy.eyebrow

    init(
        service: CoachServicing,
        maxReconnects: Int = 1,
        reconnectDelay: Duration = .milliseconds(600),
        sleep: @escaping @Sendable (Duration) async -> Void = { delay in
            try? await Task.sleep(for: delay)
        }
    ) {
        self.service = service
        self.maxReconnects = maxReconnects
        self.reconnectDelay = reconnectDelay
        self.sleep = sleep
    }

    /// Why the conversation on screen is saved data that could not be refreshed.
    var refreshFailure: LoadError? {
        refreshes.failure
    }

    var trimmedInput: String {
        input.trimmingCharacters(in: .whitespacesAndNewlines)
    }

    var canSend: Bool {
        !trimmedInput.isEmpty && !isSending && isComposing
    }

    var isComposing: Bool {
        screen == .content || screen == .empty
    }

    func start() async {
        guard !hasStarted else { return }
        hasStarted = true
        await load()
    }

    func refresh() async {
        hasStarted = true
        await load()
    }

    /// Starts the server thread after the root has already confirmed AI consent and chosen
    /// the server engine from the AI settings.
    func startAfterConsentCheck() async {
        guard !hasStarted else { return }
        hasStarted = true
        screen = .loading
        composerError = nil
        await loadThreadList()
    }

    func send() async {
        let content = trimmedInput
        guard !content.isEmpty, !isSending, isComposing else { return }
        composerError = nil
        if threadId == nil {
            if !(await ensureThread()) { return }
        }
        guard let threadId else {
            composerError = "The coach could not start a conversation. Try again."
            return
        }
        input = ""
        let baseline = serverMessageIDs()
        let assistantID = "local-assistant-\(UUID().uuidString)"
        draftBaselines[assistantID] = baseline
        messages.append(CoachMessageItem(
            id: "local-user-\(UUID().uuidString)",
            role: .user,
            text: content
        ))
        messages.append(CoachMessageItem(
            id: assistantID,
            role: .assistant,
            text: "",
            isStreaming: true
        ))
        screen = .content
        isSending = true
        await streamReply(
            threadId: threadId,
            content: content,
            assistantID: assistantID,
            baselineIDs: baseline
        )
    }

    func serverMessageIDs() -> Set<String> {
        Set(messages.filter { message in
            !message.id.hasPrefix("local-") && message.id != "pending-proposals"
        }.map(\.id))
    }

    func ensureThread() async -> Bool {
        let result = await service.createThread(CoachThreadCreateBody(title: nil))
        switch result {
        case .success(let thread):
            threadId = thread.id
            isStale = false
            refreshes = RefreshTracker()
            return true
        case .failure(let error):
            if applyGate(error) { return false }
            composerError = error.message.isEmpty
                ? "The coach could not start a conversation. Try again."
                : error.message
            return false
        case .offline:
            composerError = "You're offline. Connect to the internet to send a message."
            return false
        }
    }

    func retry(messageID: String) async {
        guard !isSending, let threadId,
              let index = messages.firstIndex(where: { $0.id == messageID })
        else { return }
        guard let userMessage = messages[..<index].last(where: { $0.role == .user }) else {
            return
        }
        isSending = true
        let baseline = draftBaselines[messageID] ?? serverMessageIDs()
        if let detail = await freshThreadDetail(id: threadId),
           hasNewAssistantMessage(in: detail, baselineIDs: baseline) {
            await adoptServerThread(detail)
            draftBaselines[messageID] = nil
            finishSend()
            return
        }
        messages[index].text = ""
        messages[index].toolActivities = []
        messages[index].errorMessage = nil
        messages[index].canRetry = false
        messages[index].isStreaming = true
        draftBaselines[messageID] = baseline
        await streamReply(
            threadId: threadId,
            content: userMessage.text,
            assistantID: messageID,
            baselineIDs: baseline
        )
    }

    func acceptProposal(id: String) async {
        await respondToProposal(id: id, accept: true)
    }

    func rejectProposal(id: String) async {
        await respondToProposal(id: id, accept: false)
    }

    func isProposalBusy(_ id: String) -> Bool {
        messages.contains { message in
            message.proposals.contains { $0.id == id && $0.isBusy }
        }
    }

    func respondToProposal(id: String, accept: Bool) async {
        guard !isProposalBusy(id) else { return }
        updateProposalCard(id: id) { item in
            item.isBusy = true
            item.errorMessage = nil
        }
        let result: APIResult<Proposal>
        if accept {
            result = await service.acceptProposal(id: id)
        } else {
            result = await service.rejectProposal(id: id)
        }
        switch result {
        case .success(let proposal):
            updateProposalCard(id: id) { item in
                item.proposal = proposal
                item.isBusy = false
                item.errorMessage = nil
            }
        case .failure(let error):
            if applyGate(error) {
                updateProposalCard(id: id) { $0.isBusy = false }
                return
            }
            let message = error.message.isEmpty
                ? "Couldn't update the proposal. Try again."
                : error.message
            updateProposalCard(id: id) { item in
                item.isBusy = false
                item.errorMessage = message
            }
        case .offline:
            updateProposalCard(id: id) { item in
                item.isBusy = false
                item.errorMessage = "You're offline. Connect to the internet to respond."
            }
        }
    }

    func updateProposalCard(id: String, transform: (inout CoachProposalItem) -> Void) {
        for index in messages.indices {
            guard let cardIndex = messages[index].proposals.firstIndex(where: { $0.id == id }) else {
                continue
            }
            var message = messages[index]
            transform(&message.proposals[cardIndex])
            messages[index] = message
        }
    }
}
