import Foundation
import Observation

/// Whether the on-device thread has any messages yet.
public enum OnDeviceCoachConversationState: Equatable, Sendable {
    case empty
    case conversation
}

/// One question with the context needed to retry it after a context reset.
struct OnDeviceGeneration: Sendable {
    let question: String
    let history: [OnDeviceCoachMessage]
    let dataContext: String
}

/// Drives the iPhone on-device coach: the local data snapshot, prompt fitting, streaming replies,
/// retries, the cannot-do answers, consent and the phone-only conversation store.
@MainActor
@Observable
public final class OnDeviceCoachConversationModel {
    public internal(set) var messages: [OnDeviceCoachMessage]
    public var input: String
    public private(set) var isSending = false
    public private(set) var requiresConsent = false
    public private(set) var composerError: String?
    public private(set) var hasLoaded: Bool

    @ObservationIgnored let runtime: any OnDeviceCoachRuntime
    @ObservationIgnored let dataProvider: any CoachLocalDataProvider
    @ObservationIgnored let store: any OnDeviceCoachConversationStore
    @ObservationIgnored let builder: OnDeviceCoachPromptBuilder
    @ObservationIgnored let now: @Sendable () -> Date
    @ObservationIgnored let makeID: @Sendable () -> String
    @ObservationIgnored var session: (any OnDeviceCoachSession)?
    @ObservationIgnored var sessionTranscript: [String] = []

    public init(
        runtime: any OnDeviceCoachRuntime,
        dataProvider: any CoachLocalDataProvider,
        store: any OnDeviceCoachConversationStore,
        builder: OnDeviceCoachPromptBuilder = OnDeviceCoachPromptBuilder(),
        now: @escaping @Sendable () -> Date = { Date() },
        makeID: @escaping @Sendable () -> String = { UUID().uuidString },
        initialMessages: [OnDeviceCoachMessage]? = nil,
        initialInput: String = ""
    ) {
        self.runtime = runtime
        self.dataProvider = dataProvider
        self.store = store
        self.builder = builder
        self.now = now
        self.makeID = makeID
        self.input = initialInput
        if let initialMessages {
            self.messages = initialMessages
            self.hasLoaded = true
        } else {
            self.messages = []
            self.hasLoaded = false
        }
    }

    public var state: OnDeviceCoachConversationState {
        messages.isEmpty ? .empty : .conversation
    }

    public var trimmedInput: String {
        input.trimmingCharacters(in: .whitespacesAndNewlines)
    }

    public var canSend: Bool {
        !trimmedInput.isEmpty && !isSending && !requiresConsent
    }

    /// Reads the saved phone-only conversation, if it has not been loaded yet.
    public func load() async {
        guard !hasLoaded else { return }
        hasLoaded = true
        let saved = await store.load()
        messages = saved.map { message in
            var normalized = message
            normalized.isStreaming = false
            return normalized
        }
    }

    /// Deletes the local conversation and its session, for sign-out and account deletion.
    public func deleteConversation() async {
        messages = []
        input = ""
        composerError = nil
        requiresConsent = false
        session = nil
        sessionTranscript = []
        await store.clear()
    }

    public func send() async {
        let question = trimmedInput
        guard !question.isEmpty, !isSending, !requiresConsent else { return }
        composerError = nil
        let data = await dataProvider.loadLocalData(now: now())
        guard data.consent?.aiProcessing == true else {
            requiresConsent = true
            return
        }
        if let reply = OnDeviceCoachCannotDo.reply(for: question) {
            await recordCannotDo(question: question, reply: reply)
            return
        }
        let history = completedHistory(upTo: messages.count)
        let dataContext = OnDeviceCoachDataComposer.context(from: data)
        guard let plan = await planForComposer(
            question: question,
            dataContext: dataContext,
            history: history
        ) else { return }
        input = ""
        let assistantID = appendQuestion(
            question: question,
            plan: plan,
            history: history,
            dataContext: dataContext
        )
        isSending = true
        let generation = OnDeviceGeneration(
            question: question,
            history: history,
            dataContext: dataContext
        )
        await run(
            plan: plan,
            assistantID: assistantID,
            generation: generation,
            allowAutoRestart: true
        )
        isSending = false
        await persist()
    }

    private func recordCannotDo(question: String, reply: String) async {
        input = ""
        messages.append(OnDeviceCoachMessage(
            id: "local-user-\(makeID())",
            role: .user,
            text: question
        ))
        messages.append(OnDeviceCoachMessage(
            id: "local-assistant-\(makeID())",
            role: .assistant,
            text: reply,
            offersConnectAI: true
        ))
        await persist()
    }

    private func planForComposer(
        question: String,
        dataContext: String,
        history: [OnDeviceCoachMessage]
    ) async -> OnDeviceCoachPromptPlan? {
        do {
            return try await fetchPlan(
                question: question,
                dataContext: dataContext,
                history: history,
                forceSummarize: false
            )
        } catch let error as OnDeviceCoachError {
            composerError = OnDeviceCoachCopy.failureMessage(error)
            return nil
        } catch {
            composerError = OnDeviceCoachCopy.failureMessage(.failed)
            return nil
        }
    }

    private func appendQuestion(
        question: String,
        plan: OnDeviceCoachPromptPlan,
        history: [OnDeviceCoachMessage],
        dataContext: String
    ) -> String {
        if let notice = plan.restartNotice {
            messages.append(OnDeviceCoachMessage(
                id: "notice-\(makeID())",
                role: .assistant,
                text: notice,
                isNotice: true
            ))
        }
        let assistantID = "local-assistant-\(makeID())"
        messages.append(OnDeviceCoachMessage(
            id: "local-user-\(makeID())",
            role: .user,
            text: question
        ))
        messages.append(OnDeviceCoachMessage(
            id: assistantID,
            role: .assistant,
            text: "",
            isStreaming: true
        ))
        return assistantID
    }

    public func retry(messageID: String) async {
        guard !isSending,
              let assistantIndex = messages.firstIndex(where: { $0.id == messageID }),
              messages[assistantIndex].role == .assistant,
              messages[assistantIndex].canRetry,
              let userIndex = messages[..<assistantIndex].lastIndex(where: { $0.role == .user })
        else { return }
        let question = messages[userIndex].text
        composerError = nil
        let data = await dataProvider.loadLocalData(now: now())
        guard data.consent?.aiProcessing == true else {
            requiresConsent = true
            return
        }
        let history = completedHistory(upTo: userIndex)
        let dataContext = OnDeviceCoachDataComposer.context(from: data)
        let plan: OnDeviceCoachPromptPlan
        do {
            plan = try await fetchPlan(
                question: question,
                dataContext: dataContext,
                history: history,
                forceSummarize: false
            )
        } catch let error as OnDeviceCoachError {
            messages[assistantIndex].errorMessage = OnDeviceCoachCopy.failureMessage(error)
            await persist()
            return
        } catch {
            messages[assistantIndex].errorMessage = OnDeviceCoachCopy.failureMessage(.failed)
            await persist()
            return
        }
        isSending = true
        messages[assistantIndex].text = ""
        messages[assistantIndex].errorMessage = nil
        messages[assistantIndex].canRetry = false
        messages[assistantIndex].isStreaming = true
        if plan.restartNotice != nil {
            insertRestartNoticeIfNeeded(before: assistantIndex)
        }
        let generation = OnDeviceGeneration(
            question: question,
            history: history,
            dataContext: dataContext
        )
        await run(
            plan: plan,
            assistantID: messageID,
            generation: generation,
            allowAutoRestart: true
        )
        isSending = false
        await persist()
    }

    func fetchPlan(
        question: String,
        dataContext: String,
        history: [OnDeviceCoachMessage],
        forceSummarize: Bool
    ) async throws -> OnDeviceCoachPromptPlan {
        try await builder.plan(
            input: OnDeviceCoachPromptInput(
                question: question,
                dataContext: dataContext,
                history: history,
                hasActiveSession: session != nil,
                sessionTranscript: sessionTranscript,
                forceSummarize: forceSummarize
            ),
            runtime: runtime
        )
    }

    func completedHistory(upTo end: Int) -> [OnDeviceCoachMessage] {
        messages[..<end].filter { message in
            !message.isNotice && !message.isStreaming && message.errorMessage == nil
                && !message.text.isEmpty && (message.role == .user || message.role == .assistant)
        }
    }

    func persist() async {
        await store.save(messages)
    }
}
