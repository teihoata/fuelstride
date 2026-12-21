import Foundation
#if canImport(FoundationNetworking)
import FoundationNetworking
#endif
import Testing
@testable import FuelstrideKit

let syncUserID = "01936c8e-1c2a-7000-8000-000000000001"
let syncBaseDate = Date(timeIntervalSince1970: 1_797_765_600)
let successReply = StubReply.ok(json: #"{"workouts":1,"samples":1,"sleep":1}"#)

actor FakeHealthSource: HealthSyncSource {
    private var batches: [Result<HealthChangeBatch, HealthSourceError>]
    private var cursors: [String?] = []
    private var state: HealthAuthorizationState = .authorized

    init(_ batches: [Result<HealthChangeBatch, HealthSourceError>]) {
        self.batches = batches
    }

    func requestAuthorization() async throws -> HealthPermissionStatus {
        .requested
    }

    func authorizationState() async -> HealthAuthorizationState {
        state
    }

    func requestReadAuthorization() async throws {}

    func fetchChanges(cursor: String?) async throws -> HealthChangeBatch {
        cursors.append(cursor)
        guard !batches.isEmpty else {
            return HealthChangeBatch(nextCursor: cursor)
        }
        return try batches.removeFirst().get()
    }

    func requestedCursors() -> [String?] {
        cursors
    }
}

actor FailingOutboxStore: OutboxStore {
    struct StoreFailure: Error {}

    func enqueue(_ item: OutboxItem) async throws {
        throw StoreFailure()
    }

    func items() async throws -> [OutboxItem] {
        []
    }

    func remove(id: String) async throws {}

    func update(_ item: OutboxItem) async throws {
        throw StoreFailure()
    }
}

actor SleepRecorder {
    private var recorded: [Double] = []

    func sleep(_ seconds: Double) async {
        recorded.append(seconds)
    }

    func delays() -> [Double] {
        recorded
    }
}

enum StubReply: Sendable {
    case ok(json: String)
    case error(status: Int, code: String)
    case offline
}

actor SequencedResponder {
    private let replies: [StubReply]
    private var index = 0

    init(_ replies: [StubReply]) {
        self.replies = replies
    }

    func next(for request: URLRequest) throws -> (Data, HTTPURLResponse) {
        let reply = replies[min(index, replies.count - 1)]
        index += 1
        let url = try requireURL(request)
        switch reply {
        case .ok(let json):
            return (Data(json.utf8), try makeHTTPResponse(url: url, status: 200))
        case .error(let status, let code):
            let body = #"{"error":{"code":"\#(code)","message":"Stub failure"}}"#
            return (Data(body.utf8), try makeHTTPResponse(url: url, status: status))
        case .offline:
            throw URLError(.notConnectedToInternet)
        }
    }
}

func makeTransport(_ replies: [StubReply]) -> StubTransport {
    let responder = SequencedResponder(replies)
    return StubTransport { request in
        try await responder.next(for: request)
    }
}

func metricRecord(_ index: Int) -> HealthMetricRecord {
    HealthMetricRecord(
        sourceRecordId: "hk-step-\(index)",
        kind: .steps,
        value: Double(1000 + index),
        start: syncBaseDate.addingTimeInterval(Double(index)),
        end: syncBaseDate.addingTimeInterval(Double(index) + 60)
    )
}

func makeInitialBatch() -> HealthChangeBatch {
    let workout = HealthWorkoutRecord(
        sourceRecordId: "hk-workout-1",
        activity: .running,
        start: syncBaseDate,
        end: syncBaseDate.addingTimeInterval(1800),
        distanceM: 5000,
        activeEnergyKcal: 300,
        originApp: "Apple Watch",
        originDevice: "Apple Watch Series 9"
    )
    let sleep = HealthSleepRecord(
        sourceRecordId: "hk-sleep-1",
        start: syncBaseDate.addingTimeInterval(-3600),
        end: syncBaseDate
    )
    return HealthChangeBatch(
        workouts: [workout],
        metrics: [metricRecord(0)],
        sleep: [sleep],
        deletions: [HealthDeletion(kind: .sample, sourceRecordId: "hk-deleted-1")],
        nextCursor: "cursor-1"
    )
}
