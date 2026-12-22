import Foundation

extension OnDeviceCoachConversationModel {
    func run(
        plan: OnDeviceCoachPromptPlan,
        assistantID: String,
        generation: OnDeviceGeneration,
        allowAutoRestart: Bool
    ) async {
        if !plan.usesExistingSession {
            session = runtime.makeSession(instructions: OnDeviceCoachPrompt.instructions)
            sessionTranscript = []
        }
        guard let activeSession = session else {
            failDraft(
                assistantID,
                message: OnDeviceCoachCopy.failureMessage(.failed),
                canRetry: true
            )
            return
        }
        sessionTranscript.append(plan.prompt)
        var received = ""
        do {
            for try await delta in activeSession.streamResponse(to: plan.prompt) {
                try Task.checkCancellation()
                received += delta
                setText(received, for: assistantID)
            }
            guard !received.trimmingCharacters(in: .whitespacesAndNewlines).isEmpty else {
                sessionTranscript.removeLast()
                failDraft(
                    assistantID,
                    message: OnDeviceCoachCopy.failureMessage(.failed),
                    canRetry: true
                )
                return
            }
            sessionTranscript.append(received)
            finishDraft(assistantID, text: received)
        } catch {
            if sessionTranscript.last == plan.prompt {
                sessionTranscript.removeLast()
            }
            if isContextExceeded(error) && allowAutoRestart {
                await restartAfterContextExceeded(
                    assistantID: assistantID,
                    generation: generation
                )
                return
            }
            let mapped = mapError(error)
            failDraft(
                assistantID,
                message: OnDeviceCoachCopy.failureMessage(mapped),
                canRetry: mapped != .refused
            )
        }
    }

    private func restartAfterContextExceeded(
        assistantID: String,
        generation: OnDeviceGeneration
    ) async {
        session = nil
        sessionTranscript = []
        guard let index = messages.firstIndex(where: { $0.id == assistantID }) else { return }
        messages[index].text = ""
        messages[index].errorMessage = nil
        messages[index].canRetry = false
        messages[index].isStreaming = true
        let plan: OnDeviceCoachPromptPlan
        do {
            plan = try await builder.plan(
                input: OnDeviceCoachPromptInput(
                    question: generation.question,
                    dataContext: generation.dataContext,
                    history: generation.history,
                    hasActiveSession: false,
                    sessionTranscript: [],
                    forceSummarize: !generation.history.isEmpty
                ),
                runtime: runtime
            )
        } catch let error as OnDeviceCoachError {
            failDraft(
                assistantID,
                message: OnDeviceCoachCopy.failureMessage(error),
                canRetry: true
            )
            return
        } catch {
            failDraft(
                assistantID,
                message: OnDeviceCoachCopy.failureMessage(.failed),
                canRetry: true
            )
            return
        }
        if plan.restartNotice != nil {
            insertRestartNoticeIfNeeded(before: index)
        }
        await run(
            plan: plan,
            assistantID: assistantID,
            generation: generation,
            allowAutoRestart: false
        )
    }

    private func setText(_ text: String, for assistantID: String) {
        guard let index = messages.firstIndex(where: { $0.id == assistantID }) else { return }
        messages[index].text = text
        messages[index].isStreaming = true
    }

    private func finishDraft(_ assistantID: String, text: String) {
        guard let index = messages.firstIndex(where: { $0.id == assistantID }) else { return }
        messages[index].text = text
        messages[index].isStreaming = false
        messages[index].errorMessage = nil
        messages[index].canRetry = false
    }

    private func failDraft(_ assistantID: String, message: String, canRetry: Bool) {
        guard let index = messages.firstIndex(where: { $0.id == assistantID }) else { return }
        messages[index].isStreaming = false
        messages[index].errorMessage = message
        messages[index].canRetry = canRetry
    }

    func insertRestartNoticeIfNeeded(before assistantIndex: Int) {
        let lower = max(0, assistantIndex - 4)
        let hasNotice = messages[lower..<assistantIndex].contains(where: \.isNotice)
        guard !hasNotice else { return }
        let start = messages[..<assistantIndex].lastIndex { $0.role == .user }
            .map { $0 + 1 } ?? 0
        messages.insert(
            OnDeviceCoachMessage(
                id: "notice-\(makeID())",
                role: .assistant,
                text: OnDeviceCoachCopy.restartNotice,
                isNotice: true
            ),
            at: start
        )
    }

    private func isContextExceeded(_ error: Error) -> Bool {
        (error as? OnDeviceCoachError) == .contextExceeded
    }

    private func mapError(_ error: Error) -> OnDeviceCoachError {
        if let coachError = error as? OnDeviceCoachError { return coachError }
        if error is CancellationError { return .failed }
        return .failed
    }
}
