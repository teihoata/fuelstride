import Foundation
import FuelstrideKit
import Testing
@testable import Fuelstride

@MainActor
@Suite struct CoachReconnectTests {
    @Test func refreshesThreadWhenStreamEndsWithoutDoneAndDoesNotResend() async throws {
        let service = FakeCoachService()
        let model = try await makeLoadedConversationModel(service: service)
        let refreshed = try makeThreadDetail(messages: [
            TestMessage(id: "m1", role: .assistant, content: "For race week, keep the easy runs short."),
            TestMessage(id: "m2", role: .user, content: "Hi"),
            TestMessage(id: "m3", role: .assistant, content: "Full reply")
        ])
        service.selectedThreadResponses = [[.content(refreshed, isStale: false)]]
        service.streamScripts = [{ eventStream([.textDelta(delta: "Partial reply")]) }]
        model.input = "Hi"

        await model.send()

        #expect(service.streamCallCount == 1)
        #expect(service.sentMessages.count == 1)
        #expect(service.threadCallCount == 2)
        #expect(model.messages.count == 3)
        #expect(model.messages.filter { $0.role == .user }.count == 1)
        #expect(model.messages.last { $0.role == .user }?.text == "Hi")
        #expect(model.messages.last?.text == "Full reply")
        #expect(model.messages.last?.errorMessage == nil)
        #expect(model.messages.last?.isStreaming == false)
        #expect(model.isSending == false)
    }

    @Test func refreshesAfterOfflineErrorMidStreamWithoutResend() async throws {
        let service = FakeCoachService()
        let model = try await makeLoadedConversationModel(service: service)
        let refreshed = try makeThreadDetail(messages: [
            TestMessage(id: "m1", role: .assistant, content: "For race week, keep the easy runs short."),
            TestMessage(id: "m2", role: .user, content: "Hi"),
            TestMessage(id: "m3", role: .assistant, content: "Recovered reply")
        ])
        service.selectedThreadResponses = [[.content(refreshed, isStale: false)]]
        service.streamScripts = [
            { eventStream([.textDelta(delta: "Half")], error: OfflineError()) }
        ]
        model.input = "Hi"

        await model.send()

        #expect(service.streamCallCount == 1)
        #expect(service.threadCallCount == 2)
        #expect(model.messages.last?.text == "Recovered reply")
        #expect(model.messages.last?.errorMessage == nil)
        #expect(model.isSending == false)
        #expect(model.isReconnecting == false)
    }

    @Test func recoversFromUpstreamAPIErrorByRefreshingThread() async throws {
        let service = FakeCoachService()
        let model = try await makeLoadedConversationModel(service: service)
        let refreshed = try makeThreadDetail(messages: [
            TestMessage(id: "m1", role: .assistant, content: "For race week, keep the easy runs short."),
            TestMessage(id: "m2", role: .user, content: "Hi"),
            TestMessage(id: "m3", role: .assistant, content: "Second try")
        ])
        service.selectedThreadResponses = [[.content(refreshed, isStale: false)]]
        service.streamScripts = [
            {
                eventStream(
                    [.textDelta(delta: "Part")],
                    error: APIError(code: .upstreamError, message: "Trouble upstream")
                )
            }
        ]
        model.input = "Hi"

        await model.send()

        #expect(service.streamCallCount == 1)
        #expect(service.threadCallCount == 2)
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

    @Test func failedRefreshShowsOfflineErrorWithoutResend() async throws {
        let service = FakeCoachService()
        let model = try await makeLoadedConversationModel(service: service)
        service.selectedThreadResponses = [[.error(.offline)]]
        service.streamScripts = [
            { eventStream([.textDelta(delta: "Partial")], error: OfflineError()) }
        ]
        model.input = "Hi"

        await model.send()

        #expect(service.streamCallCount == 1)
        #expect(service.threadCallCount == 2)
        #expect(model.messages.last?.text == "Partial")
        #expect(model.messages.last?.errorMessage == "You're offline. Reconnect and try again.")
        #expect(model.messages.last?.canRetry == true)
        #expect(model.messages.last?.isStreaming == false)
        #expect(model.isSending == false)
    }

    @Test func endedEarlyWithNoStoredReplyShowsErrorWithoutResend() async throws {
        let service = FakeCoachService()
        let model = try await makeLoadedConversationModel(service: service)
        let unchanged = try makeThreadDetail(messages: [
            TestMessage(id: "m1", role: .assistant, content: "For race week, keep the easy runs short.")
        ])
        service.selectedThreadResponses = [[.content(unchanged, isStale: false)]]
        service.streamScripts = [{ eventStream([.textDelta(delta: "Partial reply")]) }]
        model.input = "Hi"

        await model.send()

        #expect(service.streamCallCount == 1)
        #expect(service.threadCallCount == 2)
        #expect(model.messages.filter { $0.role == .user }.count == 1)
        #expect(model.messages.last?.text == "Partial reply")
        #expect(model.messages.last?.errorMessage == "The coach stopped replying. Try again.")
        #expect(model.messages.last?.canRetry == true)
        #expect(model.messages.last?.isStreaming == false)
        #expect(model.isSending == false)
    }

    @Test func retryAdoptsStoredReplyWithoutPostingAgain() async throws {
        let service = FakeCoachService()
        let model = try await makeLoadedConversationModel(service: service)
        service.streamScripts = [
            {
                eventStream([
                    .textDelta(delta: "Partial"),
                    .error(APIErrorDetail(
                        code: .upstreamError,
                        message: "The coach lost its train of thought."
                    ))
                ])
            }
        ]
        model.input = "Hi"
        await model.send()
        let assistantID = try #require(model.messages.last?.id)
        #expect(service.streamCallCount == 1)

        let stored = try makeThreadDetail(messages: [
            TestMessage(id: "m1", role: .assistant, content: "For race week, keep the easy runs short."),
            TestMessage(id: "m2", role: .user, content: "Hi"),
            TestMessage(id: "m3", role: .assistant, content: "Stored reply")
        ])
        service.selectedThreadResponses = [[.content(stored, isStale: false)]]

        await model.retry(messageID: assistantID)

        #expect(service.streamCallCount == 1)
        #expect(model.messages.last?.text == "Stored reply")
        #expect(model.messages.last?.errorMessage == nil)
        #expect(model.messages.filter { $0.role == .user }.count == 1)
        #expect(model.isSending == false)
    }
}
