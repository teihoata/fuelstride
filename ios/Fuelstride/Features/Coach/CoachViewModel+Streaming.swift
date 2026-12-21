import Foundation
import FuelstrideKit

enum CoachStreamOutcome {
    case completed
    case gated
    case endedEarly
    case failed(String)
}

extension CoachViewModel {
    func streamReply(threadId: String, content: String, assistantID: String) async {
        var reconnects = 0
        while true {
            isReconnecting = false
            if Task.isCancelled {
                failDraft(assistantID, message: "The reply was interrupted. Try again.")
                finishSend()
                return
            }
            do {
                let outcome = try await consumeStream(
                    threadId: threadId,
                    content: content,
                    assistantID: assistantID
                )
                switch outcome {
                case .completed, .gated:
                    finishSend()
                    return
                case .failed(let message):
                    failDraft(assistantID, message: message)
                    finishSend()
                    return
                case .endedEarly:
                    if canReconnect(after: reconnects) {
                        reconnects += 1
                        await prepareReconnect(assistantID)
                        continue
                    }
                    failDraft(assistantID, message: "The coach stopped replying. Try again.")
                    finishSend()
                    return
                }
            } catch {
                if handleStreamFailure(error, reconnects: reconnects, assistantID: assistantID) {
                    reconnects += 1
                    await prepareReconnect(assistantID)
                    continue
                }
                finishSend()
                return
            }
        }
    }

    func handleStreamFailure(_ error: Error, reconnects: Int, assistantID: String) -> Bool {
        if error is CancellationError {
            failDraft(assistantID, message: "The reply was interrupted. Try again.")
            return false
        }
        if error is OfflineError {
            if canReconnect(after: reconnects) { return true }
            failDraft(assistantID, message: "You're offline. Reconnect and try again.")
            return false
        }
        if let apiError = error as? APIError {
            if applyGate(apiError) { return false }
            if shouldReconnect(apiError), canReconnect(after: reconnects) { return true }
            let message = apiError.message.isEmpty
                ? "The coach couldn't reply. Try again."
                : apiError.message
            failDraft(assistantID, message: message)
            return false
        }
        if canReconnect(after: reconnects) { return true }
        failDraft(assistantID, message: "The coach couldn't reply. Try again.")
        return false
    }

    func canReconnect(after reconnects: Int) -> Bool {
        reconnects < maxReconnects && !Task.isCancelled
    }

    func consumeStream(
        threadId: String,
        content: String,
        assistantID: String
    ) async throws -> CoachStreamOutcome {
        for try await event in service.sendMessage(threadId: threadId, content: content) {
            switch event {
            case .textDelta(let delta):
                appendText(delta, to: assistantID)
            case .toolActivity(let tool, let status, let summary):
                applyToolActivity(tool: tool, status: status, summary: summary, to: assistantID)
            case .proposal(let proposal):
                applyProposal(proposal, to: assistantID)
            case .done:
                finishDraft(assistantID)
                return .completed
            case .error(let detail):
                let error = APIError(detail: detail)
                if applyGate(error) { return .gated }
                let message = detail.message.isEmpty
                    ? "The coach couldn't reply. Try again."
                    : detail.message
                return .failed(message)
            }
        }
        return .endedEarly
    }

    func appendText(_ delta: String, to assistantID: String) {
        guard let index = messages.firstIndex(where: { $0.id == assistantID }) else { return }
        messages[index].text += delta
    }

    func applyToolActivity(
        tool: String,
        status: ToolActivityStatus,
        summary: String?,
        to assistantID: String
    ) {
        guard let index = messages.firstIndex(where: { $0.id == assistantID }) else { return }
        var activities = messages[index].toolActivities
        if let started = activities.lastIndex(where: { $0.tool == tool && $0.status == .started }) {
            activities[started].status = status
            activities[started].label = toolLabel(
                tool: tool,
                summary: summary,
                current: activities[started].label
            )
        } else {
            activities.append(CoachToolActivity(
                id: "\(tool)-\(activities.count)",
                tool: tool,
                label: toolLabel(tool: tool, summary: summary, current: nil),
                status: status
            ))
        }
        messages[index].toolActivities = activities
    }

    func applyProposal(_ proposal: Proposal, to assistantID: String) {
        for index in messages.indices {
            if let cardIndex = messages[index].proposals.firstIndex(where: { $0.id == proposal.id }) {
                messages[index].proposals[cardIndex].proposal = proposal
                return
            }
        }
        guard let index = messages.firstIndex(where: { $0.id == assistantID }) else { return }
        messages[index].proposals.append(CoachProposalItem(proposal: proposal))
    }

    func prepareReconnect(_ assistantID: String) async {
        isReconnecting = true
        if let index = messages.firstIndex(where: { $0.id == assistantID }) {
            messages[index].text = ""
            messages[index].toolActivities = []
            messages[index].errorMessage = nil
            messages[index].canRetry = false
            messages[index].isStreaming = true
        }
        await sleep(reconnectDelay)
    }

    func finishDraft(_ assistantID: String) {
        guard let index = messages.firstIndex(where: { $0.id == assistantID }) else { return }
        messages[index].isStreaming = false
        messages[index].errorMessage = nil
        messages[index].canRetry = false
    }

    func failDraft(_ assistantID: String, message: String) {
        guard let index = messages.firstIndex(where: { $0.id == assistantID }) else { return }
        messages[index].isStreaming = false
        messages[index].errorMessage = message
        messages[index].canRetry = true
    }

    func finishSend() {
        isSending = false
        isReconnecting = false
        for index in messages.indices where messages[index].isStreaming {
            messages[index].isStreaming = false
        }
    }

    func stopStreamingDrafts() {
        for index in messages.indices where messages[index].isStreaming {
            messages[index].isStreaming = false
        }
    }

    func applyGate(_ error: APIError) -> Bool {
        switch error.code {
        case .consentRequired:
            stopStreamingDrafts()
            screen = .noConsent
            isSending = false
            isReconnecting = false
            return true
        case .featureUnavailable:
            stopStreamingDrafts()
            screen = .serverUnavailable
            isSending = false
            isReconnecting = false
            return true
        default:
            return false
        }
    }

    func handleGate(_ error: LoadError) -> Bool {
        if case .api(let apiError) = error {
            return applyGate(apiError)
        }
        return false
    }

    func shouldReconnect(_ error: APIError) -> Bool {
        error.code == .upstreamError || error.code == .internalError
    }

    func errorState(for error: LoadError) -> CoachErrorState {
        switch error {
        case .offline:
            return .offline
        case .api(let apiError):
            return .message(apiError.message.isEmpty
                ? "The coach could not load your conversation."
                : apiError.message)
        }
    }

    func lastState<Value: Sendable>(
        _ stream: AsyncStream<Loadable<Value>>
    ) async -> Loadable<Value> {
        var last: Loadable<Value> = .loading
        for await state in stream {
            last = state
        }
        return last
    }

    func toolLabel(tool: String, summary: String?, current: String?) -> String {
        if let summary, !summary.trimmingCharacters(in: .whitespacesAndNewlines).isEmpty {
            return summary
        }
        if let current, !current.isEmpty {
            return current
        }
        if let known = Self.knownToolLabels[tool] {
            return known
        }
        let words = tool.replacingOccurrences(of: "_", with: " ")
        return words.isEmpty ? "Checking your data" : "Checking \(words)"
    }

    private static let knownToolLabels: [String: String] = [
        "get_profile_and_goal": "Reading your profile and goal",
        "get_training_summary": "Looking at your recent training",
        "list_workouts": "Looking at your workouts",
        "get_recovery_trend": "Looking at your recovery",
        "get_active_plan": "Reading your active plan",
        "get_nutrition_targets": "Checking your nutrition targets",
        "get_meal_plan": "Reading your meal plan",
        "get_grocery_list": "Reading your grocery list",
        "get_pantry": "Checking your pantry",
        "propose_plan_adjustment": "Drafting a plan change",
        "propose_meal_swap": "Drafting a meal swap",
        "propose_grocery_change": "Drafting a grocery change"
    ]
}
