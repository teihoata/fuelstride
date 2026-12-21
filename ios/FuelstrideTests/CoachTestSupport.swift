import Foundation
import FuelstrideKit
import Testing
@testable import Fuelstride

@MainActor
final class FakeCoachService: CoachServicing {
    var consentStates: [Loadable<Consent>] = []
    var threadStates: [Loadable<CoachThreadListResponse>] = []
    var selectedThreadStates: [Loadable<CoachThreadDetail>] = []
    var selectedThreadResponses: [[Loadable<CoachThreadDetail>]] = []
    var proposalStates: [Loadable<ProposalListResponse>] = []
    var createThreadResult: APIResult<CoachThread> = .offline
    var acceptResult: APIResult<Proposal> = .offline
    var rejectResult: APIResult<Proposal> = .offline
    var streamScripts: [() -> AsyncThrowingStream<CoachStreamEvent, Error>] = []

    var threadsCallCount = 0
    var threadCallCount = 0
    var createThreadCallCount = 0
    var streamCallCount = 0
    var sentMessages: [(threadId: String, content: String)] = []
    var acceptedIDs: [String] = []
    var rejectedIDs: [String] = []

    func threads() -> AsyncStream<Loadable<CoachThreadListResponse>> {
        threadsCallCount += 1
        return loadableStream(threadStates)
    }

    func thread(id: String) -> AsyncStream<Loadable<CoachThreadDetail>> {
        threadCallCount += 1
        if !selectedThreadResponses.isEmpty {
            return loadableStream(selectedThreadResponses.removeFirst())
        }
        return loadableStream(selectedThreadStates)
    }

    func pendingProposals() -> AsyncStream<Loadable<ProposalListResponse>> {
        loadableStream(proposalStates)
    }

    func consent() -> AsyncStream<Loadable<Consent>> {
        loadableStream(consentStates)
    }

    func createThread(_ body: CoachThreadCreateBody) async -> APIResult<CoachThread> {
        createThreadCallCount += 1
        return createThreadResult
    }

    func sendMessage(threadId: String, content: String) -> AsyncThrowingStream<CoachStreamEvent, Error> {
        streamCallCount += 1
        sentMessages.append((threadId, content))
        guard !streamScripts.isEmpty else {
            return eventStream([.done(messageId: "m-default")])
        }
        let script = streamScripts.removeFirst()
        return script()
    }

    func acceptProposal(id: String) async -> APIResult<Proposal> {
        acceptedIDs.append(id)
        return acceptResult
    }

    func rejectProposal(id: String) async -> APIResult<Proposal> {
        rejectedIDs.append(id)
        return rejectResult
    }
}

@MainActor
func makeModel(
    service: FakeCoachService,
    maxReconnects: Int = 1
) -> CoachViewModel {
    CoachViewModel(service: service, maxReconnects: maxReconnects, reconnectDelay: .zero) { _ in }
}

func loadableStream<Value: Sendable>(
    _ states: [Loadable<Value>]
) -> AsyncStream<Loadable<Value>> {
    AsyncStream { continuation in
        for state in states {
            continuation.yield(state)
        }
        continuation.finish()
    }
}

func eventStream(
    _ events: [CoachStreamEvent],
    error: Error? = nil
) -> AsyncThrowingStream<CoachStreamEvent, Error> {
    AsyncThrowingStream { continuation in
        for event in events {
            continuation.yield(event)
        }
        if let error {
            continuation.finish(throwing: error)
        } else {
            continuation.finish()
        }
    }
}

@MainActor
func waitUntil(
    iterations: Int = 500,
    _ condition: () -> Bool
) async -> Bool {
    for _ in 0..<iterations {
        if condition() { return true }
        await Task.yield()
    }
    return condition()
}

func decodeJSON<Value: Decodable>(_ type: Value.Type, _ json: String) throws -> Value {
    try StrictJSONDecoder().decode(type, from: Data(json.utf8))
}

func quotedJSON(_ value: String) -> String {
    guard let data = try? JSONEncoder().encode(value) else { return "\"\"" }
    return String(bytes: data, encoding: .utf8) ?? "\"\""
}

func makeConsent(aiProcessing: Bool = true) throws -> Consent {
    try decodeJSON(Consent.self, """
    {
      "userId": "u1",
      "aiProcessing": \(aiProcessing ? "true" : "false"),
      "aiSources": ["apple_health"],
      "grantedAt": "2026-12-01T08:05:00Z"
    }
    """)
}

func makeThread(id: String = "t1", title: String = "Half marathon block") throws -> CoachThread {
    try decodeJSON(CoachThread.self, """
    {
      "id": "\(id)",
      "userId": "u1",
      "title": \(quotedJSON(title)),
      "createdAt": "2026-12-18T08:00:00Z",
      "updatedAt": "2026-12-20T09:30:00Z"
    }
    """)
}

func makeThreadPage(_ threads: [CoachThread]) throws -> CoachThreadListResponse {
    let items = try JSONEncoder().encode(threads)
    let itemsText = String(bytes: items, encoding: .utf8) ?? "[]"
    let json = """
    {"items": \(itemsText), "nextCursor": null}
    """
    return try decodeJSON(CoachThreadListResponse.self, json)
}

struct TestMessage {
    let id: String
    let role: CoachMessageRole
    let content: String
}

func makeThreadDetail(
    id: String = "t1",
    messages: [TestMessage]
) throws -> CoachThreadDetail {
    let messageJSON = messages.map { message in
        """
        {
          "id": "\(message.id)",
          "threadId": "\(id)",
          "role": "\(message.role.rawValue)",
          "content": \(quotedJSON(message.content)),
          "createdAt": "2026-12-20T09:30:00Z"
        }
        """
    }.joined(separator: ",")
    return try decodeJSON(CoachThreadDetail.self, """
    {
      "id": "\(id)",
      "userId": "u1",
      "title": "Half marathon block",
      "createdAt": "2026-12-18T08:00:00Z",
      "updatedAt": "2026-12-20T09:30:00Z",
      "messages": [\(messageJSON)]
    }
    """)
}

func makeProposal(
    id: String = "p1",
    status: String = "pending",
    summary: String = "A four-week threshold block with a cutback week."
) throws -> Proposal {
    try decodeJSON(Proposal.self, """
    {
      "id": "\(id)",
      "userId": "u1",
      "kind": "training_plan",
      "payload": {"title": "Race week"},
      "summary": \(quotedJSON(summary)),
      "status": "\(status)",
      "createdBy": "coach"
    }
    """)
}

func makeProposalPage(_ proposals: [Proposal]) throws -> ProposalListResponse {
    let items = try JSONEncoder().encode(proposals)
    let itemsText = String(bytes: items, encoding: .utf8) ?? "[]"
    let json = """
    {"items": \(itemsText), "nextCursor": null}
    """
    return try decodeJSON(ProposalListResponse.self, json)
}

@MainActor
func makeLoadedConversationModel(
    service: FakeCoachService,
    messages: [TestMessage] = [
        TestMessage(id: "m1", role: .assistant, content: "For race week, keep the easy runs short.")
    ],
    proposals: [Proposal] = []
) async throws -> CoachViewModel {
    let thread = try makeThread()
    let detail = try makeThreadDetail(messages: messages)
    service.consentStates = [.content(try makeConsent(), isStale: false)]
    service.threadStates = [.content(try makeThreadPage([thread]), isStale: false)]
    service.selectedThreadStates = [.content(detail, isStale: false)]
    service.proposalStates = [.content(try makeProposalPage(proposals), isStale: false)]
    let model = makeModel(service: service)
    await model.start()
    return model
}
