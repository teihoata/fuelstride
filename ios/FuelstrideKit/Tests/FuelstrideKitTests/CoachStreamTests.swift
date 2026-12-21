import Foundation
#if canImport(FoundationNetworking)
import FoundationNetworking
#endif
import Testing
@testable import FuelstrideKit

@Suite struct CoachStreamTests {
    private let baseURL = testBaseURL()
    private let tokens = AuthTokens(accessToken: "access-1", refreshToken: "refresh-1")

    private func lineStream(_ lines: [String]) -> AsyncThrowingStream<String, Error> {
        AsyncThrowingStream { continuation in
            for line in lines {
                continuation.yield(line)
            }
            continuation.finish()
        }
    }

    @Test func streamsCoachEventsAndSendsRequest() async throws {
        let events = try JSONDecoder().decode(
            [JSONValue].self,
            from: try FixtureLoader.data(named: "send-coach-message.response.json")
        )
        let frames = events.map { value -> String in
            let data = try? JSONEncoder().encode(value)
            return "data: " + (String(bytes: data ?? Data(), encoding: .utf8) ?? "")
        }
        let lines = [": heartbeat", ""] + frames.flatMap { [$0, ""] }
        let transport = StubTransport(
            unary: { request in
                (Data(), try makeHTTPResponse(url: try requireURL(request), status: 200))
            },
            stream: { request in
                (self.lineStream(lines), try makeHTTPResponse(url: try requireURL(request), status: 200))
            }
        )
        let client = APIClient(
            baseURL: baseURL,
            transport: transport,
            tokenStore: InMemoryTokenStore(tokens: tokens)
        )
        var received: [CoachStreamEvent] = []
        for try await event in client.streamCoachMessage(threadId: "thread-1", content: "Taper?") {
            received.append(event)
        }
        #expect(received.count == 4)
        if case .textDelta(let delta) = received[0] {
            #expect(delta == "For race week, keep the easy runs short.")
        } else {
            Issue.record("Expected text_delta")
        }
        if case .toolActivity(let tool, let status, let summary) = received[1] {
            #expect(tool == "get_active_plan")
            #expect(status == .completed)
            #expect(summary == "Read the active plan")
        } else {
            Issue.record("Expected tool_activity")
        }
        if case .proposal(let proposal) = received[2] {
            #expect(proposal.kind == .trainingPlan)
        } else {
            Issue.record("Expected proposal")
        }
        if case .done(let messageId) = received[3] {
            #expect(messageId == "01936c8e-1c2a-7000-8000-000000000023")
        } else {
            Issue.record("Expected done")
        }
        let request = try #require(transport.requests.first)
        #expect(request.httpMethod == "POST")
        #expect(request.url?.path == "/v1/coach/threads/thread-1/messages")
        #expect(request.value(forHTTPHeaderField: "Accept") == "text/event-stream")
        #expect(request.value(forHTTPHeaderField: "Authorization") == "Bearer access-1")
        let body = try StrictJSONDecoder().decode(SendCoachMessageBody.self, from: try requireBody(request))
        #expect(body.content == "Taper?")
    }

    @Test func stopsAfterDoneEvent() async throws {
        let lines = [
            #"data: {"type":"text_delta","delta":"Hi"}"#,
            "",
            #"data: {"type":"done","messageId":"m1"}"#,
            "",
            #"data: {"type":"text_delta","delta":"Never sent"}"#,
            ""
        ]
        let transport = StubTransport(
            unary: { request in
                (Data(), try makeHTTPResponse(url: try requireURL(request), status: 200))
            },
            stream: { request in
                (self.lineStream(lines), try makeHTTPResponse(url: try requireURL(request), status: 200))
            }
        )
        let client = APIClient(
            baseURL: baseURL,
            transport: transport,
            tokenStore: InMemoryTokenStore(tokens: tokens)
        )
        var received: [CoachStreamEvent] = []
        for try await event in client.streamCoachMessage(threadId: "thread-1", content: "Hi") {
            received.append(event)
        }
        #expect(received.count == 2)
    }

    @Test func surfacesErrorEvent() async throws {
        let lines = [
            #"data: {"type":"error","error":{"code":"rate_limited","message":"Slow down"}}"#,
            ""
        ]
        let transport = StubTransport(
            unary: { request in
                (Data(), try makeHTTPResponse(url: try requireURL(request), status: 200))
            },
            stream: { request in
                (self.lineStream(lines), try makeHTTPResponse(url: try requireURL(request), status: 200))
            }
        )
        let client = APIClient(
            baseURL: baseURL,
            transport: transport,
            tokenStore: InMemoryTokenStore(tokens: tokens)
        )
        var received: [CoachStreamEvent] = []
        for try await event in client.streamCoachMessage(threadId: "thread-1", content: "Hi") {
            received.append(event)
        }
        #expect(received.count == 1)
        if case .error(let error) = received.first {
            #expect(error.code == .rateLimited)
            #expect(error.message == "Slow down")
        } else {
            Issue.record("Expected error event")
        }
    }

    @Test func throwsAPIErrorForHTTPFailure() async throws {
        let errorBody = Data(#"{"error":{"code":"feature_unavailable","message":"AI is off"}}"#.utf8)
        let lines = [String(bytes: errorBody, encoding: .utf8) ?? ""]
        let transport = StubTransport(
            unary: { request in
                (Data(), try makeHTTPResponse(url: try requireURL(request), status: 200))
            },
            stream: { request in
                (self.lineStream(lines), try makeHTTPResponse(url: try requireURL(request), status: 503))
            }
        )
        let client = APIClient(
            baseURL: baseURL,
            transport: transport,
            tokenStore: InMemoryTokenStore(tokens: tokens)
        )
        do {
            for try await _ in client.streamCoachMessage(threadId: "thread-1", content: "Hi") {}
            Issue.record("Expected an error")
        } catch let error as APIError {
            #expect(error.code == .featureUnavailable)
            #expect(error.message == "AI is off")
        }
    }

    @Test func throwsOfflineErrorWhenDisconnected() async throws {
        let transport = StubTransport(
            unary: { request in
                (Data(), try makeHTTPResponse(url: try requireURL(request), status: 200))
            },
            stream: { _ in
                throw URLError(.notConnectedToInternet)
            }
        )
        let client = APIClient(
            baseURL: baseURL,
            transport: transport,
            tokenStore: InMemoryTokenStore(tokens: tokens)
        )
        do {
            for try await _ in client.streamCoachMessage(threadId: "thread-1", content: "Hi") {}
            Issue.record("Expected an offline error")
        } catch let error as OfflineError {
            #expect(error == OfflineError())
        }
    }

    @Test func refreshesOnceWhenStreamRequestIsUnauthorized() async throws {
        let refreshed = AuthTokens(accessToken: "new-access", refreshToken: "refresh-2")
        let refreshCalls = LockedCounter()
        let streamCalls = LockedCounter()
        let transport = StubTransport(
            unary: { request in
                let url = try requireURL(request)
                #expect(url.path == "/v1/auth/refresh")
                _ = refreshCalls.increment()
                return (try JSONEncoder().encode(refreshed), try makeHTTPResponse(url: url, status: 200))
            },
            stream: { request in
                let url = try requireURL(request)
                let call = streamCalls.increment()
                if call == 1 {
                    #expect(request.value(forHTTPHeaderField: "Authorization") == "Bearer old-access")
                    return (self.lineStream([]), try makeHTTPResponse(url: url, status: 401))
                }
                #expect(request.value(forHTTPHeaderField: "Authorization") == "Bearer new-access")
                let lines = [#"data: {"type":"done","messageId":"m2"}"#, ""]
                return (self.lineStream(lines), try makeHTTPResponse(url: url, status: 200))
            }
        )
        let store = InMemoryTokenStore(
            tokens: AuthTokens(accessToken: "old-access", refreshToken: "refresh-1")
        )
        let client = APIClient(baseURL: baseURL, transport: transport, tokenStore: store)
        var received: [CoachStreamEvent] = []
        for try await event in client.streamCoachMessage(threadId: "thread-1", content: "Hi") {
            received.append(event)
        }
        #expect(received.count == 1)
        #expect(refreshCalls.value == 1)
        #expect(streamCalls.value == 2)
        let tokens = try? await store.loadTokens()
        #expect(tokens?.accessToken == "new-access")
    }
}
