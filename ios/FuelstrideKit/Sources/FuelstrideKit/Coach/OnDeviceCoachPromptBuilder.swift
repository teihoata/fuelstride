import Foundation

/// One prompt-fitting request: the current question, the phone's data block, the visible history
/// and the state of the current model session.
public struct OnDeviceCoachPromptInput: Equatable, Sendable {
    public let question: String
    public let dataContext: String
    public let history: [OnDeviceCoachMessage]
    public let hasActiveSession: Bool
    public let sessionTranscript: [String]
    public let forceSummarize: Bool

    public init(
        question: String,
        dataContext: String,
        history: [OnDeviceCoachMessage],
        hasActiveSession: Bool,
        sessionTranscript: [String],
        forceSummarize: Bool = false
    ) {
        self.question = question
        self.dataContext = dataContext
        self.history = history
        self.hasActiveSession = hasActiveSession
        self.sessionTranscript = sessionTranscript
        self.forceSummarize = forceSummarize
    }
}

/// The result of fitting the conversation into the model's measured context window.
public struct OnDeviceCoachPromptPlan: Equatable, Sendable {
    public let prompt: String
    public let usesExistingSession: Bool
    public let restartNotice: String?
    public let summarizedEarlierHistory: Bool

    public init(
        prompt: String,
        usesExistingSession: Bool,
        restartNotice: String?,
        summarizedEarlierHistory: Bool
    ) {
        self.prompt = prompt
        self.usesExistingSession = usesExistingSession
        self.restartNotice = restartNotice
        self.summarizedEarlierHistory = summarizedEarlierHistory
    }
}

private struct PromptBudget {
    let input: Int
    let reserve: Int

    init(contextSize: Int, responseReserveTokens: Int) {
        let safeContext = max(contextSize, 128)
        reserve = max(16, min(responseReserveTokens, safeContext / 4))
        input = max(32, safeContext - reserve)
    }
}

private struct BasePrompt {
    let text: String
    let tokens: Int
}

private struct FitResult {
    let prompt: String
    let summary: String
    let recent: [OnDeviceCoachMessage]
    let totalTokens: Int
}

private struct FreshPlanContext {
    let input: OnDeviceCoachPromptInput
    let base: BasePrompt
    let conversation: [OnDeviceCoachMessage]
    let instructionTokens: Int
    let budget: PromptBudget
    let runtime: any OnDeviceCoachRuntime
}

/// Fits the prompt and as much verbatim history as the measured context window allows. History
/// that does not fit is replaced by a short deterministic summary and a fresh session; the full
/// visible conversation is never cut.
public struct OnDeviceCoachPromptBuilder: Sendable {
    public let responseReserveTokens: Int
    public let summaryTokenLimit: Int

    public init(responseReserveTokens: Int = 400, summaryTokenLimit: Int = 80) {
        self.responseReserveTokens = responseReserveTokens
        self.summaryTokenLimit = summaryTokenLimit
    }

    public func plan(
        input: OnDeviceCoachPromptInput,
        runtime: any OnDeviceCoachRuntime
    ) async throws -> OnDeviceCoachPromptPlan {
        let budget = PromptBudget(
            contextSize: runtime.contextSize,
            responseReserveTokens: responseReserveTokens
        )
        let instructionTokens = await runtime.tokenCount(for: OnDeviceCoachPrompt.instructions)
        let base = try await basePrompt(
            input: input,
            instructionTokens: instructionTokens,
            budget: budget,
            runtime: runtime
        )
        if input.hasActiveSession && !input.forceSummarize {
            let transcriptTokens = await joinedTokenCount(
                input.sessionTranscript,
                runtime: runtime
            )
            let promptTokens = await runtime.tokenCount(for: base.text)
            if instructionTokens + transcriptTokens + promptTokens <= budget.input {
                return OnDeviceCoachPromptPlan(
                    prompt: base.text,
                    usesExistingSession: true,
                    restartNotice: nil,
                    summarizedEarlierHistory: false
                )
            }
        }
        let conversation = conversationHistory(from: input.history)
        guard !conversation.isEmpty else {
            return OnDeviceCoachPromptPlan(
                prompt: base.text,
                usesExistingSession: false,
                restartNotice: nil,
                summarizedEarlierHistory: false
            )
        }
        let context = FreshPlanContext(
            input: input,
            base: base,
            conversation: conversation,
            instructionTokens: instructionTokens,
            budget: budget,
            runtime: runtime
        )
        return try await freshPlan(context)
    }

    private func basePrompt(
        input: OnDeviceCoachPromptInput,
        instructionTokens: Int,
        budget: PromptBudget,
        runtime: any OnDeviceCoachRuntime
    ) async throws -> BasePrompt {
        let text = input.dataContext.isEmpty
            ? "My question: \(input.question)"
            : "\(input.dataContext)\n\nMy question: \(input.question)"
        let tokens = await runtime.tokenCount(for: text)
        if instructionTokens + tokens <= budget.input {
            return BasePrompt(text: text, tokens: tokens)
        }
        let minimalText = "My question: \(input.question)"
        let minimalTokens = await runtime.tokenCount(for: minimalText)
        guard instructionTokens + minimalTokens < budget.input else {
            throw OnDeviceCoachError.messageTooLong
        }
        return BasePrompt(text: minimalText, tokens: minimalTokens)
    }

    private func freshPlan(_ context: FreshPlanContext) async throws -> OnDeviceCoachPromptPlan {
        var base = context.base
        let mustSummarize = context.input.forceSummarize || context.input.hasActiveSession
        if mustSummarize && context.budget.input - (context.instructionTokens + base.tokens) < 12 {
            let minimalText = "My question: \(context.input.question)"
            let minimalTokens = await context.runtime.tokenCount(for: minimalText)
            if context.instructionTokens + minimalTokens < context.budget.input {
                base = BasePrompt(text: minimalText, tokens: minimalTokens)
            }
        }
        let available = max(0, context.budget.input - context.instructionTokens - base.tokens)
        let allHistoryPrompt = composeFresh(
            base: base.text,
            summary: "",
            recent: context.conversation
        )
        let allHistoryPromptTokens = await context.runtime.tokenCount(for: allHistoryPrompt)
        let allHistoryTokens = context.instructionTokens + allHistoryPromptTokens
        let needsSummary = mustSummarize || allHistoryTokens > context.budget.input
        let summaryReserve = needsSummary
            ? max(4, min(summaryTokenLimit, max(4, available / 3)))
            : 0
        let maxRecent = mustSummarize
            ? max(0, context.conversation.count - 1)
            : context.conversation.count
        let recent = await selectRecent(
            context.conversation,
            maxCount: maxRecent,
            tokenBudget: max(0, available - summaryReserve),
            runtime: context.runtime
        )
        var summary = await summaryText(
            for: Array(context.conversation.prefix(context.conversation.count - recent.count)),
            tokenLimit: summaryReserve,
            runtime: context.runtime
        )
        if summary.isEmpty && recent.count < context.conversation.count {
            summary = await summaryText(
                for: Array(context.conversation.prefix(context.conversation.count - recent.count)),
                tokenLimit: available,
                runtime: context.runtime
            )
        }
        let fitted = await fitPrompt(
            context,
            base: base,
            summary: summary,
            recent: recent,
            summaryReserve: summaryReserve
        )
        guard fitted.totalTokens <= context.budget.input else {
            throw OnDeviceCoachError.messageTooLong
        }
        let droppedCount = context.conversation.count - fitted.recent.count
        let restarted = mustSummarize || droppedCount > 0
        return OnDeviceCoachPromptPlan(
            prompt: fitted.prompt,
            usesExistingSession: false,
            restartNotice: restarted ? OnDeviceCoachCopy.restartNotice : nil,
            summarizedEarlierHistory: droppedCount > 0 && !fitted.summary.isEmpty
        )
    }

    private func fitPrompt(
        _ context: FreshPlanContext,
        base: BasePrompt,
        summary initialSummary: String,
        recent initialRecent: [OnDeviceCoachMessage],
        summaryReserve: Int
    ) async -> FitResult {
        var recent = initialRecent
        var summary = initialSummary
        var prompt = composeFresh(base: base.text, summary: summary, recent: recent)
        let promptTokens = await context.runtime.tokenCount(for: prompt)
        var total = context.instructionTokens + promptTokens
        while total > context.budget.input && !recent.isEmpty {
            recent.removeFirst()
            let dropped = Array(context.conversation.prefix(context.conversation.count - recent.count))
            summary = await summaryText(
                for: dropped,
                tokenLimit: summaryReserve,
                runtime: context.runtime
            )
            prompt = composeFresh(base: base.text, summary: summary, recent: recent)
            let updatedTokens = await context.runtime.tokenCount(for: prompt)
            total = context.instructionTokens + updatedTokens
        }
        if total > context.budget.input {
            summary = ""
            prompt = composeFresh(base: base.text, summary: "", recent: recent)
            let promptTokens = await context.runtime.tokenCount(for: prompt)
            total = context.instructionTokens + promptTokens
        }
        return FitResult(prompt: prompt, summary: summary, recent: recent, totalTokens: total)
    }

    private func selectRecent(
        _ conversation: [OnDeviceCoachMessage],
        maxCount: Int,
        tokenBudget: Int,
        runtime: any OnDeviceCoachRuntime
    ) async -> [OnDeviceCoachMessage] {
        var recent: [OnDeviceCoachMessage] = []
        var used = 0
        for message in conversation.suffix(maxCount).reversed() {
            let tokens = await runtime.tokenCount(for: historyLine(message))
            if used + tokens <= tokenBudget {
                recent.insert(message, at: 0)
                used += tokens
            } else {
                break
            }
        }
        return recent
    }

    private func conversationHistory(
        from history: [OnDeviceCoachMessage]
    ) -> [OnDeviceCoachMessage] {
        history.filter { message in
            !message.isNotice && !message.isStreaming && message.errorMessage == nil
                && !message.text.isEmpty && (message.role == .user || message.role == .assistant)
        }
    }

    private func composeFresh(
        base: String,
        summary: String,
        recent: [OnDeviceCoachMessage]
    ) -> String {
        var parts: [String] = []
        if !summary.isEmpty {
            parts.append("Earlier conversation summary: \(summary)")
        }
        if !recent.isEmpty {
            let lines = recent.map(historyLine).joined(separator: "\n")
            parts.append("Recent conversation:\n\(lines)")
        }
        parts.append(base)
        return parts.joined(separator: "\n\n")
    }

    private func historyLine(_ message: OnDeviceCoachMessage) -> String {
        "\(message.role == .user ? "Person" : "Coach"): \(message.text)"
    }

    private func joinedTokenCount(
        _ parts: [String],
        runtime: any OnDeviceCoachRuntime
    ) async -> Int {
        guard !parts.isEmpty else { return 0 }
        return await runtime.tokenCount(for: parts.joined(separator: "\n"))
    }

    private func summaryText(
        for dropped: [OnDeviceCoachMessage],
        tokenLimit: Int,
        runtime: any OnDeviceCoachRuntime
    ) async -> String {
        guard tokenLimit > 0, !dropped.isEmpty else { return "" }
        let count = dropped.count
        let firstQuestion = dropped.first { $0.role == .user }?.text ?? ""
        let lastReply = dropped.last { $0.role == .assistant }?.text ?? ""
        let base = "Earlier conversation (\(count) messages)."
        let candidates = [
            "\(base) First question: \"\(snippet(firstQuestion, 120))\". "
                + "Latest reply began: \"\(snippet(lastReply, 120))\".",
            "\(base) First question: \"\(snippet(firstQuestion, 60))\". "
                + "Latest reply began: \"\(snippet(lastReply, 60))\".",
            "\(base) First question: \"\(snippet(firstQuestion, 40))\".",
            "Earlier: \(count) messages."
        ]
        for candidate in candidates where await runtime.tokenCount(for: candidate) <= tokenLimit {
            return candidate
        }
        return ""
    }

    private func snippet(_ text: String, _ limit: Int) -> String {
        let flattened = text.replacingOccurrences(of: "\n", with: " ")
            .trimmingCharacters(in: .whitespacesAndNewlines)
        if flattened.count <= limit { return flattened }
        return String(flattened.prefix(limit)).trimmingCharacters(in: .whitespaces) + "…"
    }
}
