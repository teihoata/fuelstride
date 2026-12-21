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
    var composerError: String?
    var threadId: String?
    var hasStarted = false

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

    func load() async {
        screen = .loading
        composerError = nil
        guard await consentAllowsChat() else { return }
        await loadThreadList()
    }

    func consentAllowsChat() async -> Bool {
        let consentState = await lastState(service.consent())
        switch consentState {
        case .content(let consent, _):
            if consent.aiProcessing { return true }
            screen = .noConsent
            return false
        case .empty:
            screen = .noConsent
            return false
        case .error(let error):
            if handleGate(error) { return false }
            screen = .error(errorState(for: error))
            return false
        case .loading:
            screen = .error(.message("The coach could not check your AI setting. Try again."))
            return false
        }
    }

    func loadThreadList() async {
        var loadedThread: CoachThread?
        var stale = false
        var loadError: LoadError?
        for await state in service.threads() {
            switch state {
            case .loading:
                break
            case .content(let page, let isStale):
                loadError = nil
                stale = isStale
                if let thread = page.items.first {
                    loadedThread = thread
                    threadId = thread.id
                    if !(await loadThread(id: thread.id)) { return }
                } else {
                    loadedThread = nil
                    threadId = nil
                    messages = []
                }
            case .empty:
                loadError = nil
                loadedThread = nil
                threadId = nil
                messages = []
                stale = false
            case .error(let error):
                loadError = error
            }
        }
        if let loadError {
            if handleGate(loadError) { return }
            screen = .error(errorState(for: loadError))
            return
        }
        isStale = stale
        if loadedThread != nil {
            await loadPendingProposals()
            screen = .content
        } else {
            messages = []
            screen = .empty
        }
    }

    func loadThread(id: String) async -> Bool {
        var failure: LoadError?
        for await state in service.thread(id: id) {
            switch state {
            case .loading:
                break
            case .content(let detail, let stale):
                failure = nil
                self.isStale = stale
                messages = detail.messages.map { CoachMessageItem(message: $0) }
            case .empty:
                failure = nil
                messages = []
            case .error(let error):
                failure = error
            }
        }
        if let failure {
            if handleGate(failure) { return false }
            screen = .error(errorState(for: failure))
            return false
        }
        return true
    }

    func loadPendingProposals() async {
        let state = await lastState(service.pendingProposals())
        switch state {
        case .content(let page, _):
            let existing = Set(messages.flatMap { $0.proposals.map(\.id) })
            let cards = page.items
                .filter { !existing.contains($0.id) }
                .map { CoachProposalItem(proposal: $0) }
            if !cards.isEmpty {
                messages.append(CoachMessageItem(
                    id: "pending-proposals",
                    role: .assistant,
                    text: "",
                    proposals: cards
                ))
            }
        case .error(let error):
            _ = handleGate(error)
        case .loading, .empty:
            break
        }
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
        let assistantID = "local-assistant-\(UUID().uuidString)"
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
        await streamReply(threadId: threadId, content: content, assistantID: assistantID)
    }

    func ensureThread() async -> Bool {
        let result = await service.createThread(CoachThreadCreateBody(title: nil))
        switch result {
        case .success(let thread):
            threadId = thread.id
            isStale = false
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
        messages[index].text = ""
        messages[index].toolActivities = []
        messages[index].errorMessage = nil
        messages[index].canRetry = false
        messages[index].isStreaming = true
        isSending = true
        await streamReply(
            threadId: threadId,
            content: userMessage.text,
            assistantID: messageID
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
