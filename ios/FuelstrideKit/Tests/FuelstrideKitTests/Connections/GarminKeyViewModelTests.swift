import Foundation
import Testing
@testable import FuelstrideKit

private actor StubKeyService: ConnectionKeyServicing {
    var listResults: [APIResult<ConnectionListResponse>]
    var keyResult: APIResult<Connection>
    var deleteResult: APIResult<EmptyResponse>
    private(set) var sentKeys: [String] = []
    private(set) var deleted: [SourceId] = []
    private(set) var listCalls = 0

    init(
        listResults: [APIResult<ConnectionListResponse>] = [],
        keyResult: APIResult<Connection> = .offline,
        deleteResult: APIResult<EmptyResponse> = .offline
    ) {
        self.listResults = listResults
        self.keyResult = keyResult
        self.deleteResult = deleteResult
    }

    func listConnections(query: PaginationQuery) async -> APIResult<ConnectionListResponse> {
        listCalls += 1
        return listResults.isEmpty ? .offline : listResults.removeFirst()
    }

    func setConnectionKey(provider: SourceId, _ body: ConnectionKeyBody) async -> APIResult<Connection> {
        sentKeys.append(body.apiKey)
        return keyResult
    }

    func deleteConnection(provider: SourceId) async -> APIResult<EmptyResponse> {
        deleted.append(provider)
        return deleteResult
    }
}

/// Holds the list answer back until the test lets it go.
private actor HeldListService: ConnectionKeyServicing {
    private let listResult: APIResult<ConnectionListResponse>
    private let keyResult: APIResult<Connection>
    private var held: CheckedContinuation<Void, Never>?

    init(listResult: APIResult<ConnectionListResponse>, keyResult: APIResult<Connection>) {
        self.listResult = listResult
        self.keyResult = keyResult
    }

    var isHolding: Bool { held != nil }

    func release() {
        held?.resume()
        held = nil
    }

    func listConnections(query: PaginationQuery) async -> APIResult<ConnectionListResponse> {
        await withCheckedContinuation { held = $0 }
        return listResult
    }

    func setConnectionKey(provider: SourceId, _ body: ConnectionKeyBody) async -> APIResult<Connection> {
        keyResult
    }

    func deleteConnection(provider: SourceId) async -> APIResult<EmptyResponse> {
        .success(EmptyResponse())
    }
}

private func garmin(_ status: String, synced: String? = nil) throws -> Connection {
    let syncedField = synced.map { #","lastSyncedAt":"\#($0)""# } ?? ""
    let json = #"{"provider":"garmin","status":"\#(status)","available":true,"attribution":"Garmin","#
        + #""policyNote":null,"connectMethod":"api_key"\#(syncedField)}"#
    return try StrictJSONDecoder().decode(Connection.self, from: Data(json.utf8))
}

private func page(_ connection: Connection) throws -> ConnectionListResponse {
    let item = try #require(String(bytes: try JSONEncoder().encode(connection), encoding: .utf8))
    let json = #"{"items":[\#(item)],"nextCursor":null}"#
    return try StrictJSONDecoder().decode(ConnectionListResponse.self, from: Data(json.utf8))
}

private let syncedAt = "2026-12-22T01:00:00Z"

@MainActor
@Suite struct GarminKeyViewModelTests {
    @Test func savesATrimmedKeyAndForgetsIt() async throws {
        let service = StubKeyService(keyResult: .success(try garmin("connected")))
        let model = GarminKeyViewModel(service: service, connection: try garmin("disconnected"))
        model.applyPastedKey(["  example-key \n"])
        #expect(model.canConnect)

        #expect(await model.connect())

        #expect(await service.sentKeys == ["example-key"])
        #expect(model.keyDraft.isEmpty)
        #expect(model.status == .connected)
        #expect(!model.showsKeyForm)
        #expect(model.isWaitingForFirstSync)
        #expect(model.message == GarminKeyCopy.savedMessage)
    }

    @Test(arguments: [
        (APIErrorCode.validationError, GarminKeyProblem.keyNotAccepted),
        (.upstreamError, .garminUnreachable),
        (.rateLimited, .garminUnreachable),
        (.featureUnavailable, .unavailable),
        (.unauthorized, .signedOut),
        (.internalError, .server)
    ])
    func explainsAFailedCheckAndForgetsTheKey(code: APIErrorCode, problem: GarminKeyProblem) async throws {
        let service = StubKeyService(keyResult: .failure(APIError(code: code, message: "example-key")))
        let model = GarminKeyViewModel(
            service: service,
            connection: try garmin("disconnected"),
            keyDraft: "example-key"
        )

        #expect(await model.connect() == false)

        #expect(model.failure == GarminKeyFailure(action: .checking, problem: problem))
        #expect(model.failure?.message.contains("example-key") == false)
        #expect(model.keyDraft.isEmpty)
        #expect(model.status == .disconnected)
    }

    @Test func offlineSaysTheKeyWasNotSaved() async throws {
        let model = GarminKeyViewModel(
            service: StubKeyService(),
            connection: try garmin("needs_reauth"),
            keyDraft: "example-key"
        )

        await model.connect()

        #expect(model.failure?.problem == .offline)
        #expect(model.failure?.message.contains("wasn't saved") == true)
        #expect(model.keyDraft.isEmpty)
        #expect(model.showsKeyForm)
    }

    @Test func anEmptyKeyIsNotSent() async throws {
        let service = StubKeyService()
        let model = GarminKeyViewModel(service: service, connection: try garmin("disconnected"), keyDraft: "  ")

        #expect(!model.canConnect)
        await model.connect()

        #expect(await service.sentKeys.isEmpty)
    }

    @Test func replacingShowsTheFormAndCancellingKeepsTheOldKey() async throws {
        let model = GarminKeyViewModel(
            service: StubKeyService(),
            connection: try garmin("connected", synced: syncedAt)
        )
        #expect(!model.showsKeyForm)

        model.startReplacing()
        model.keyDraft = "example-key"
        #expect(model.showsKeyForm)
        model.cancelReplacing()

        #expect(!model.showsKeyForm)
        #expect(model.keyDraft.isEmpty)
        #expect(model.lastSyncedAt == syncedAt)
    }

    @Test func aRejectedReplacementStaysOnTheForm() async throws {
        let service = StubKeyService(keyResult: .failure(APIError(code: .validationError, message: "No")))
        let model = GarminKeyViewModel(
            service: service,
            connection: try garmin("connected", synced: syncedAt),
            keyDraft: "example-key",
            isReplacing: true
        )

        await model.connect()

        #expect(model.isReplacing)
        #expect(model.status == .connected)
    }

    @Test func followsTheFirstSyncUntilItFinishes() async throws {
        let service = StubKeyService(listResults: [
            .success(try page(try garmin("connected"))),
            .success(try page(try garmin("connected", synced: syncedAt)))
        ])
        let model = GarminKeyViewModel(service: service, connection: try garmin("connected"))

        await model.followFirstSync {}

        #expect(model.lastSyncedAt == syncedAt)
        #expect(await service.listCalls == 2)
    }

    @Test func stopsFollowingAfterTheLastAttempt() async throws {
        let service = StubKeyService()
        let model = GarminKeyViewModel(service: service, connection: try garmin("connected"))

        await model.followFirstSync(attempts: 3) {}

        #expect(await service.listCalls == 3)
        #expect(model.failure?.problem == .offline)
    }

    @Test func refreshShowsAnExpiredKey() async throws {
        let service = StubKeyService(listResults: [.success(try page(try garmin("needs_reauth")))])
        let model = GarminKeyViewModel(service: service, connection: try garmin("connected", synced: syncedAt))

        await model.refresh()

        #expect(model.status == .needsReauth)
        #expect(model.showsKeyForm)
    }

    @Test func anOlderReadDoesNotUndoASavedKey() async throws {
        let service = HeldListService(
            listResult: .success(try page(try garmin("needs_reauth"))),
            keyResult: .success(try garmin("connected", synced: syncedAt))
        )
        let model = GarminKeyViewModel(service: service, connection: try garmin("needs_reauth"))
        let read = Task { await model.refresh() }
        while await !service.isHolding {
            await Task.yield()
        }

        model.keyDraft = "example-key"
        await model.connect()
        await service.release()
        await read.value

        #expect(model.status == .connected)
        #expect(model.lastSyncedAt == syncedAt)
    }

    @Test func disconnectsAfterConfirming() async throws {
        let service = StubKeyService(deleteResult: .success(EmptyResponse()))
        let model = GarminKeyViewModel(service: service, connection: try garmin("connected", synced: syncedAt))

        model.requestDisconnect()
        #expect(model.isShowingDisconnectConfirmation)
        await model.confirmDisconnect()

        #expect(await service.deleted == [.garmin])
        #expect(model.status == .disconnected)
        #expect(model.lastSyncedAt == nil)
        #expect(model.message == GarminKeyCopy.disconnectedMessage)
    }

    @Test func aFailedDisconnectKeepsTheConnection() async throws {
        let model = GarminKeyViewModel(
            service: StubKeyService(),
            connection: try garmin("connected", synced: syncedAt)
        )

        await model.confirmDisconnect()

        #expect(model.status == .connected)
        #expect(model.failure == GarminKeyFailure(action: .disconnecting, problem: .offline))
    }
}
