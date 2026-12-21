import Foundation
import FuelstrideKit
import Testing
@testable import Fuelstride

@MainActor
@Suite struct CoachStreamingTests {
    @Test func streamsTextAndToolActivityIntoDraft() async throws {
        let service = FakeCoachService()
        let model = try await makeLoadedConversationModel(service: service)
        let (stream, continuation) = AsyncThrowingStream<CoachStreamEvent, Error>.makeStream()
        service.streamScripts = [{ stream }]
        model.input = "How is my training?"
        let sendTask = Task { await model.send() }

        let started = await waitUntil {
            model.messages.count == 3 && model.messages.last?.isStreaming == true && model.isSending
        }
        #expect(started)
        continuation.yield(.toolActivity(
            tool: "get_training_summary",
            status: .started,
            summary: nil
        ))
        let sawStartedTool = await waitUntil {
            model.messages.last?.toolActivities.first?.status == .started
        }
        #expect(sawStartedTool)
        #expect(model.messages.last?.toolActivities.first?.label == "Looking at your recent training")

        continuation.yield(.textDelta(delta: "Your load"))
        let sawText = await waitUntil {
            model.messages.last?.text == "Your load"
        }
        #expect(sawText)

        continuation.yield(.toolActivity(
            tool: "get_training_summary",
            status: .completed,
            summary: "Looking at your last 4 weeks"
        ))
        let sawCompletedTool = await waitUntil {
            model.messages.last?.toolActivities.first?.status == .completed
        }
        #expect(sawCompletedTool)
        let activities = model.messages.last?.toolActivities ?? []
        #expect(activities.count == 1)
        #expect(activities.first?.label == "Looking at your last 4 weeks")

        continuation.yield(.textDelta(delta: " is steady."))
        continuation.yield(.done(messageId: "m9"))
        continuation.finish()
        await sendTask.value

        #expect(service.streamCallCount == 1)
        #expect(model.messages.last?.text == "Your load is steady.")
        #expect(model.messages.last?.isStreaming == false)
        #expect(model.isSending == false)
        #expect(model.messages.first { $0.role == .user }?.text == "How is my training?")
    }

    @Test func reconnectsWhenStreamEndsWithoutDone() async throws {
        let service = FakeCoachService()
        let model = try await makeLoadedConversationModel(service: service)
        service.streamScripts = [
            { eventStream([.textDelta(delta: "Partial reply")]) },
            {
                eventStream([
                    .textDelta(delta: "Full reply"),
                    .done(messageId: "m9")
                ])
            }
        ]
        model.input = "Hi"

        await model.send()

        #expect(service.streamCallCount == 2)
        #expect(service.sentMessages.count == 2)
        #expect(service.sentMessages.allSatisfy { $0.content == "Hi" && $0.threadId == "t1" })
        #expect(model.messages.count == 3)
        #expect(model.messages.filter { $0.role == .user }.count == 1)
        #expect(model.messages.last?.text == "Full reply")
        #expect(model.messages.last?.errorMessage == nil)
        #expect(model.messages.last?.isStreaming == false)
        #expect(model.isSending == false)
    }

    @Test func reconnectsAfterOfflineErrorMidStream() async throws {
        let service = FakeCoachService()
        let model = try await makeLoadedConversationModel(service: service)
        service.streamScripts = [
            { eventStream([.textDelta(delta: "Half")], error: OfflineError()) },
            {
                eventStream([
                    .textDelta(delta: "Recovered reply"),
                    .done(messageId: "m9")
                ])
            }
        ]
        model.input = "Hi"

        await model.send()

        #expect(service.streamCallCount == 2)
        #expect(model.messages.last?.text == "Recovered reply")
        #expect(model.messages.last?.errorMessage == nil)
        #expect(model.isSending == false)
        #expect(model.isReconnecting == false)
    }

    @Test func recoversFromUpstreamAPIErrorOnReconnect() async throws {
        let service = FakeCoachService()
        let model = try await makeLoadedConversationModel(service: service)
        service.streamScripts = [
            {
                eventStream(
                    [.textDelta(delta: "Part")],
                    error: APIError(code: .upstreamError, message: "Trouble upstream")
                )
            },
            {
                eventStream([
                    .textDelta(delta: "Second try"),
                    .done(messageId: "m9")
                ])
            }
        ]
        model.input = "Hi"

        await model.send()

        #expect(service.streamCallCount == 2)
        #expect(model.messages.last?.text == "Second try")
        #expect(model.messages.last?.errorMessage == nil)
        #expect(model.isSending == false)
    }

    @Test func nonRetryableAPIErrorStopsWithoutReconnect() async throws {
        let service = FakeCoachService()
        let model = try await makeLoadedConversationModel(service: service)
        service.streamScripts = [
            {
                eventStream(
                    [.textDelta(delta: "Half")],
                    error: APIError(code: .rateLimited, message: "Slow down for a minute.")
                )
            }
        ]
        model.input = "Hi"

        await model.send()

        #expect(service.streamCallCount == 1)
        #expect(model.messages.last?.text == "Half")
        #expect(model.messages.last?.errorMessage == "Slow down for a minute.")
        #expect(model.messages.last?.canRetry == true)
        #expect(model.messages.last?.isStreaming == false)
        #expect(model.isSending == false)
    }

    @Test func failsAfterReconnectAttemptsAreExhausted() async throws {
        let service = FakeCoachService()
        let model = try await makeLoadedConversationModel(service: service)
        service.streamScripts = [
            { eventStream([.textDelta(delta: "First partial")]) },
            {
                eventStream(
                    [.textDelta(delta: "Second partial")],
                    error: OfflineError()
                )
            }
        ]
        model.input = "Hi"

        await model.send()

        #expect(service.streamCallCount == 2)
        #expect(model.messages.last?.text == "Second partial")
        #expect(model.messages.last?.errorMessage == "You're offline. Reconnect and try again.")
        #expect(model.messages.last?.canRetry == true)
        #expect(model.messages.last?.isStreaming == false)
        #expect(model.isSending == false)
    }

    @Test func errorEventKeepsPartialTextAndRetryResends() async throws {
        let service = FakeCoachService()
        let model = try await makeLoadedConversationModel(service: service)
        service.streamScripts = [
            {
                eventStream([
                    .textDelta(delta: "Aim for"),
                    .error(APIErrorDetail(
                        code: .upstreamError,
                        message: "The coach lost its train of thought."
                    ))
                ])
            },
            {
                eventStream([
                    .textDelta(delta: "Fresh answer"),
                    .done(messageId: "m9")
                ])
            }
        ]
        model.input = "What should I eat?"

        await model.send()

        let assistantID = try #require(model.messages.last?.id)
        #expect(service.streamCallCount == 1)
        #expect(model.messages.last?.text == "Aim for")
        #expect(model.messages.last?.errorMessage == "The coach lost its train of thought.")
        #expect(model.messages.last?.canRetry == true)
        #expect(model.messages.last?.isStreaming == false)
        #expect(model.isSending == false)

        await model.retry(messageID: assistantID)

        #expect(service.streamCallCount == 2)
        #expect(service.sentMessages.map(\.content) == ["What should I eat?", "What should I eat?"])
        #expect(model.messages.filter { $0.role == .user }.count == 1)
        #expect(model.messages.last?.text == "Fresh answer")
        #expect(model.messages.last?.errorMessage == nil)
        #expect(model.messages.last?.canRetry == false)
        #expect(model.messages.last?.isStreaming == false)
        #expect(model.isSending == false)
    }

    @Test func featureUnavailableMidStreamShowsServerOffState() async throws {
        let service = FakeCoachService()
        let model = try await makeLoadedConversationModel(service: service)
        service.streamScripts = [
            {
                eventStream([
                    .textDelta(delta: "Partial"),
                    .error(APIErrorDetail(code: .featureUnavailable, message: "AI is not configured"))
                ])
            }
        ]
        model.input = "Hi"

        await model.send()

        #expect(service.streamCallCount == 1)
        #expect(model.screen == .serverUnavailable)
        #expect(model.isSending == false)
        #expect(model.isStreamingDraftForTests == false)
    }

    @Test func consentRequiredMidStreamShowsAiOffState() async throws {
        let service = FakeCoachService()
        let model = try await makeLoadedConversationModel(service: service)
        service.streamScripts = [
            {
                eventStream([
                    .textDelta(delta: "Partial"),
                    .error(APIErrorDetail(code: .consentRequired, message: "Turn on AI processing"))
                ])
            }
        ]
        model.input = "Hi"

        await model.send()

        #expect(service.streamCallCount == 1)
        #expect(model.screen == .noConsent)
        #expect(model.isSending == false)
        #expect(model.isStreamingDraftForTests == false)
    }

    @Test func firstMessageCreatesThreadWhenHistoryIsEmpty() async throws {
        let service = FakeCoachService()
        let thread = try makeThread()
        service.consentStates = [.content(try makeConsent(), isStale: false)]
        service.threadStates = [.empty]
        service.proposalStates = [.empty]
        service.createThreadResult = .success(thread)
        service.streamScripts = [
            {
                eventStream([
                    .textDelta(delta: "Hello back"),
                    .done(messageId: "m1")
                ])
            }
        ]
        let model = makeModel(service: service)
        await model.start()
        #expect(model.screen == .empty)
        model.input = "Hello"

        await model.send()

        #expect(service.createThreadCallCount == 1)
        #expect(model.threadId == "t1")
        #expect(model.screen == .content)
        #expect(model.messages.count == 2)
        #expect(model.messages[0].role == .user)
        #expect(model.messages[0].text == "Hello")
        #expect(model.messages[1].text == "Hello back")
        #expect(service.sentMessages.first?.threadId == "t1")
        #expect(model.isSending == false)
    }
}

private extension CoachViewModel {
    var isStreamingDraftForTests: Bool {
        messages.contains { $0.isStreaming }
    }
}
