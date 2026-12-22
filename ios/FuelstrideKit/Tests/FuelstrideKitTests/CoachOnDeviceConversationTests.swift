import Foundation
import Testing
@testable import FuelstrideKit

@MainActor
private func makeConversation(
    runtime: FakeCoachRuntime = FakeCoachRuntime(),
    data: CoachLocalData? = nil,
    store: any OnDeviceCoachConversationStore = InMemoryOnDeviceCoachConversationStore(),
    builder: OnDeviceCoachPromptBuilder = OnDeviceCoachPromptBuilder(),
    initialMessages: [OnDeviceCoachMessage]? = nil
) async throws -> OnDeviceCoachConversationModel {
    let local = try data ?? makeCoachLocalData(consent: try makeCoachConsent())
    let provider = FakeCoachDataProvider(data: local)
    let model = OnDeviceCoachConversationModel(
        runtime: runtime,
        dataProvider: provider,
        store: store,
        builder: builder,
        now: { Date(timeIntervalSince1970: 1_797_897_600) },
        initialMessages: initialMessages
    )
    await model.load()
    return model
}

@MainActor
@Suite struct OnDeviceCoachConversationTests {
    @Test func nothingRunsWithoutAiConsent() async throws {
        let runtime = FakeCoachRuntime()
        let data = try makeCoachLocalData(consent: try makeCoachConsent(aiProcessing: false))
        let model = try await makeConversation(runtime: runtime, data: data)
        model.input = "How was my week?"

        await model.send()

        #expect(model.requiresConsent)
        #expect(model.messages.isEmpty)
        #expect(runtime.sessionsCreated == 0)
        #expect(runtime.prompts.isEmpty)
        #expect(model.input == "How was my week?")
    }

    @Test func streamingReplyUpdatesAndPersistsTheConversation() async throws {
        let runtime = FakeCoachRuntime()
        runtime.streamScripts = [coachStream(["Your ", "readiness ", "is 78."])]
        let store = InMemoryOnDeviceCoachConversationStore()
        let model = try await makeConversation(runtime: runtime, store: store)
        model.input = "How is my readiness?"

        await model.send()

        #expect(model.state == .conversation)
        #expect(model.messages.count == 2)
        #expect(model.messages[0].role == .user)
        #expect(model.messages[1].text == "Your readiness is 78.")
        #expect(!model.messages[1].isStreaming)
        #expect(model.messages[1].errorMessage == nil)
        #expect(!model.isSending)
        let saved = await store.load()
        #expect(saved.count == 2)
        #expect(saved[1].text == "Your readiness is 78.")
        #expect(runtime.instructions.first == OnDeviceCoachPrompt.instructions)
        #expect(runtime.prompts.first?.contains("My question: How is my readiness?") == true)
        #expect(runtime.prompts.first?.contains("Today is 22/12/2026.") == true)
    }

    @Test func readOnlyRequestsAnswerWithoutCallingTheModelAndOfferConnectAnAI() async throws {
        let runtime = FakeCoachRuntime()
        let model = try await makeConversation(runtime: runtime)
        model.input = "Rewrite my training plan"

        await model.send()

        #expect(model.messages.count == 2)
        #expect(model.messages[1].text == "Changing your training plan needs a connected AI.")
        #expect(model.messages[1].offersConnectAI)
        #expect(runtime.sessionsCreated == 0)
        #expect(runtime.prompts.isEmpty)
    }

    @Test func retryAfterAFailedReplyReusesTheUsersMessage() async throws {
        let runtime = FakeCoachRuntime()
        runtime.streamScripts = [
            coachStream(["Half an "], error: OnDeviceCoachError.failed),
            coachStream(["A full reply."])
        ]
        let model = try await makeConversation(runtime: runtime)
        model.input = "How was my week?"
        await model.send()

        #expect(model.messages.count == 2)
        let failed = model.messages[1]
        #expect(failed.errorMessage == OnDeviceCoachCopy.failureMessage(.failed))
        #expect(failed.canRetry)
        #expect(!failed.isStreaming)

        await model.retry(messageID: failed.id)

        #expect(model.messages.count == 2)
        #expect(model.messages.filter { $0.role == .user }.count == 1)
        #expect(model.messages[1].text == "A full reply.")
        #expect(model.messages[1].errorMessage == nil)
        #expect(!model.messages[1].canRetry)
        #expect(runtime.prompts.count == 2)
    }

    @Test func longConversationStartsFreshWithSummaryNoticeAndKeepsVisibleHistory() async throws {
        let runtime = FakeCoachRuntime(contextSize: 180)
        let store = InMemoryOnDeviceCoachConversationStore()
        let builder = OnDeviceCoachPromptBuilder(responseReserveTokens: 20, summaryTokenLimit: 24)
        let model = try await makeConversation(
            runtime: runtime,
            store: store,
            builder: builder
        )
        model.input = "How was my week?"
        await model.send()
        #expect(runtime.sessionsCreated == 1)
        for index in 1...6 {
            model.input = "Tell me more about training question number \(index)"
            await model.send()
        }

        #expect(runtime.sessionsCreated > 1)
        #expect(model.messages.contains { $0.isNotice && $0.text == OnDeviceCoachCopy.restartNotice })
        #expect(model.messages.filter { $0.role == .user }.count == 7)
        #expect(runtime.prompts.contains { $0.contains("Earlier conversation summary:") })
        let saved = await store.load()
        #expect(saved.filter { $0.role == .user }.count == 7)
    }

    @Test func contextExceededMidStreamRestartsFreshWithSummaryAndRetries() async throws {
        let runtime = FakeCoachRuntime()
        runtime.streamScripts = [
            coachStream(["First answer."]),
            coachStream(["Partial answer "], error: OnDeviceCoachError.contextExceeded),
            coachStream(["Fresh answer after restart."])
        ]
        let model = try await makeConversation(runtime: runtime)
        model.input = "How was my week?"
        await model.send()
        #expect(model.messages.last?.text == "First answer.")

        model.input = "What should I eat today?"
        await model.send()

        #expect(runtime.sessionsCreated >= 2)
        #expect(model.messages.contains { $0.isNotice && $0.text == OnDeviceCoachCopy.restartNotice })
        #expect(model.messages.last?.text == "Fresh answer after restart.")
        #expect(model.messages.last?.errorMessage == nil)
        #expect(model.messages.filter { $0.role == .user }.count == 2)
        #expect(runtime.prompts.contains { $0.contains("Earlier conversation summary:") })
    }

    @Test func messageTooLongKeepsInputAndDoesNotCallTheModel() async throws {
        let runtime = FakeCoachRuntime(contextSize: 120)
        let builder = OnDeviceCoachPromptBuilder(responseReserveTokens: 20)
        let model = try await makeConversation(runtime: runtime, builder: builder)
        model.input = Array(repeating: "word", count: 200).joined(separator: " ")

        await model.send()

        #expect(model.messages.isEmpty)
        #expect(model.composerError == OnDeviceCoachCopy.failureMessage(.messageTooLong))
        #expect(runtime.prompts.isEmpty)
    }

    @Test func deleteConversationClearsTheStoreAndSession() async throws {
        let runtime = FakeCoachRuntime()
        let store = InMemoryOnDeviceCoachConversationStore()
        let model = try await makeConversation(runtime: runtime, store: store)
        model.input = "How was my week?"
        await model.send()
        let savedBefore = await store.load()
        #expect(savedBefore.count == 2)

        await model.deleteConversation()

        #expect(model.messages.isEmpty)
        let savedAfter = await store.load()
        #expect(savedAfter.isEmpty)
        let reloaded = try await makeConversation(runtime: runtime, store: store)
        #expect(reloaded.state == .empty)
    }

    @Test func fileStoreRoundTripsAndClearsSynchronously() async throws {
        let directory = FileManager.default.temporaryDirectory
            .appendingPathComponent("coach-store-\(UUID().uuidString)", isDirectory: true)
        defer { try? FileManager.default.removeItem(at: directory) }
        let url = directory.appendingPathComponent("on-device-coach.json")
        let store = FileOnDeviceCoachConversationStore(url: url)
        let messages = [
            OnDeviceCoachMessage(id: "1", role: .user, text: "Today?"),
            OnDeviceCoachMessage(id: "2", role: .assistant, text: "Readiness is 78.")
        ]

        await store.save(messages)
        let loaded = await store.load()
        #expect(loaded == messages)

        store.clearSynchronously()
        let cleared = await store.load()
        #expect(cleared.isEmpty)
        #expect(!FileManager.default.fileExists(atPath: url.path))
    }
}
