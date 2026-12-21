import Foundation
import Testing
@testable import Fuelstride
@testable import FuelstrideKit

@MainActor
@Suite struct SettingsConnectionsViewModelTests {
    private func makeModel(
        service: FakeSettingsService,
        health: FakeSettingsHealth = FakeSettingsHealth(),
        state: SettingsScreenState<[Connection]>? = nil,
        healthInfo: SettingsHealthInfo = SettingsHealthInfo(
            authorization: .notDetermined,
            lastSyncAt: nil
        )
    ) -> SettingsConnectionsViewModel {
        SettingsConnectionsViewModel(
            services: service,
            healthService: health,
            initialState: state,
            initialHealth: healthInfo
        )
    }

    @Test func loadShowsVisibleCloudProvidersAndHealth() async throws {
        let service = fakeSettingsService()
        let health = FakeSettingsHealth()
        health.statusInfo = SettingsHealthInfo(authorization: .authorized, lastSyncAt: fixedSettingsDate)
        let items = [
            try SettingsFixtures.makeConnection(provider: .appleHealth, status: .connected),
            try SettingsFixtures.makeConnection(provider: .oura, status: .connected, available: true),
            try SettingsFixtures.makeConnection(provider: .garmin, status: .disconnected, available: false),
            try SettingsFixtures.makeConnection(provider: .withings, status: .disconnected, available: true),
            try SettingsFixtures.makeConnection(provider: .strava, status: .connected, available: true),
            try SettingsFixtures.makeConnection(provider: .healthConnect, status: .connected)
        ]
        service.connectionsResults = [.success(SettingsFixtures.makeConnections(items))]
        let model = makeModel(service: service, health: health)
        #expect(model.state == .loading)

        await model.loadIfNeeded()

        guard case .content(let connections, let isStale) = model.state else {
            Issue.record("Expected content")
            return
        }
        #expect(!isStale)
        #expect(connections.map(\.provider) == [.oura, .withings, .strava])
        #expect(model.health.authorization == .authorized)
        #expect(model.health.lastSyncAt == fixedSettingsDate)
    }

    @Test func loadShowsEmptyWhenNoCloudProviders() async {
        let service = fakeSettingsService()
        service.connectionsResults = [.success(SettingsFixtures.makeConnections([]))]
        let model = makeModel(service: service)
        await model.load()
        #expect(model.state == .empty)
    }

    @Test func loadMapsErrorsAndOffline() async {
        let service = fakeSettingsService()
        service.connectionsResults = [.failure(APIError(code: .internalError, message: "No"))]
        let model = makeModel(service: service)
        await model.load()
        #expect(model.state == .error(.api(.internalError)))

        service.connectionsResults = [.offline]
        await model.load()
        #expect(model.state == .error(.offline))
    }

    @Test func initialStatesCoverSavedContent() throws {
        let connection = try SettingsFixtures.makeConnection(provider: .oura, status: .connected)
        let model = makeModel(
            service: fakeSettingsService(),
            state: .content([connection], isStale: true)
        )
        #expect(model.state.isStale)
        #expect(model.state.value == [connection])
    }

    @Test func beginConnectStoresPendingRequest() async throws {
        let service = fakeSettingsService()
        service.startConnectionResult = .success(try SettingsFixtures.makeConnectionStart())
        let model = makeModel(service: service, state: .empty)
        let request = await model.beginConnect(provider: .oura)
        let pending = try #require(request)
        #expect(pending.provider == .oura)
        #expect(pending.state == "example-state")
        #expect(model.pendingAuthorization == pending)
        #expect(model.isConnecting == nil)

        let second = await model.beginConnect(provider: .whoop)
        #expect(second == nil)
        #expect(service.startedProviders == [.oura])
    }

    @Test func beginConnectRejectsInvalidLinkAndMapsErrors() async throws {
        let service = fakeSettingsService()
        service.startConnectionResult = .success(
            try SettingsFixtures.makeConnectionStart(url: "not a url")
        )
        let model = makeModel(service: service, state: .empty)
        let invalid = await model.beginConnect(provider: .oura)
        #expect(invalid == nil)
        #expect(model.actionError != nil)
        #expect(model.pendingAuthorization == nil)

        service.startConnectionResult = .failure(APIError(code: .featureUnavailable, message: "Off"))
        let failed = await model.beginConnect(provider: .oura)
        #expect(failed == nil)
        #expect(model.actionError == .api(.featureUnavailable))

        service.startConnectionResult = .offline
        let offline = await model.beginConnect(provider: .oura)
        #expect(offline == nil)
        #expect(model.actionError == .offline)
    }

    @Test func cancellingConnectionClearsPendingRequest() async throws {
        let service = fakeSettingsService()
        service.startConnectionResult = .success(try SettingsFixtures.makeConnectionStart())
        let model = makeModel(service: service, state: .empty)
        _ = await model.beginConnect(provider: .oura)
        model.connectionCancelled()
        #expect(model.pendingAuthorization == nil)
        #expect(model.notice?.kind == .info)
        #expect(model.actionError == nil)
    }

    @Test func callbackSuccessConnectsAndUpdatesList() async throws {
        let service = fakeSettingsService()
        service.startConnectionResult = .success(try SettingsFixtures.makeConnectionStart())
        let initial = try SettingsFixtures.makeConnection(provider: .oura)
        let model = makeModel(service: service, state: .content([initial], isStale: false))
        _ = await model.beginConnect(provider: .oura)
        let connected = try SettingsFixtures.makeConnection(provider: .oura, status: .connected)
        service.callbackResult = .success(connected)

        await model.handleCallback(SettingsFixtures.callbackURL(code: "abc", state: "example-state"))

        #expect(model.pendingAuthorization == nil)
        #expect(service.callbackCalls == [
            SettingsCallbackCall(provider: .oura, code: "abc", state: "example-state", error: nil)
        ])
        #expect(model.state.value?.first?.status == .connected)
        #expect(model.notice?.title == "Oura is connected")
        #expect(model.actionError == nil)
        #expect(!model.isCompletingConnection)
    }

    @Test func callbackAppendsToEmptyList() async throws {
        let service = fakeSettingsService()
        service.startConnectionResult = .success(try SettingsFixtures.makeConnectionStart())
        let model = makeModel(service: service, state: .empty)
        _ = await model.beginConnect(provider: .garmin)
        let connected = try SettingsFixtures.makeConnection(provider: .garmin, status: .connected)
        service.callbackResult = .success(connected)
        await model.handleCallback(SettingsFixtures.callbackURL())
        #expect(model.state.value?.map(\.provider) == [.garmin])
    }

    @Test func callbackWithoutPendingRequestFails() async {
        let service = fakeSettingsService()
        let model = makeModel(service: service, state: .empty)
        await model.handleCallback(SettingsFixtures.callbackURL())
        #expect(model.actionError != nil)
        #expect(service.callbackCalls.isEmpty)
    }

    @Test func callbackWithWrongStateDoesNotCallTheAPI() async throws {
        let service = fakeSettingsService()
        service.startConnectionResult = .success(try SettingsFixtures.makeConnectionStart())
        let model = makeModel(service: service, state: .empty)
        _ = await model.beginConnect(provider: .oura)
        await model.handleCallback(SettingsFixtures.callbackURL(state: "wrong-state"))
        #expect(model.actionError == .message(SettingsCallbackError.stateMismatch.message))
        #expect(model.pendingAuthorization == nil)
        #expect(service.callbackCalls.isEmpty)
    }

    @Test func callbackProviderErrorIsReportedAndUpserted() async throws {
        let service = fakeSettingsService()
        service.startConnectionResult = .success(try SettingsFixtures.makeConnectionStart())
        let model = makeModel(
            service: service,
            state: .content([try SettingsFixtures.makeConnection(provider: .oura)], isStale: false)
        )
        _ = await model.beginConnect(provider: .oura)
        service.callbackResult = .success(
            try SettingsFixtures.makeConnection(provider: .oura, status: .error)
        )
        await model.handleCallback(
            SettingsFixtures.callbackURL(code: nil, error: "access_denied")
        )
        #expect(service.callbackCalls == [
            SettingsCallbackCall(
                provider: .oura,
                code: nil,
                state: "example-state",
                error: "access_denied"
            )
        ])
        #expect(model.actionError == .message("Couldn't connect Oura. Try again."))
        #expect(model.state.value?.first?.status == .error)
    }

    @Test func callbackApiFailureAndOfflineSetErrors() async throws {
        let service = fakeSettingsService()
        service.startConnectionResult = .success(try SettingsFixtures.makeConnectionStart())
        let model = makeModel(service: service, state: .empty)
        _ = await model.beginConnect(provider: .oura)
        service.callbackResult = .failure(APIError(code: .upstreamError, message: "No"))
        await model.handleCallback(SettingsFixtures.callbackURL())
        #expect(model.actionError == .api(.upstreamError))

        _ = await model.beginConnect(provider: .oura)
        service.callbackResult = .offline
        await model.handleCallback(SettingsFixtures.callbackURL())
        #expect(model.actionError == .offline)
    }

    @Test func disconnectRefreshesConnections() async throws {
        let service = fakeSettingsService()
        let connected = try SettingsFixtures.makeConnection(provider: .oura, status: .connected)
        let disconnected = try SettingsFixtures.makeConnection(provider: .oura)
        service.connectionsResults = [.success(SettingsFixtures.makeConnections([disconnected]))]
        service.deleteConnectionResult = .success(EmptyResponse())
        let model = makeModel(service: service, state: .content([connected], isStale: false))

        await model.disconnect(provider: .oura)

        #expect(service.deletedProviders == [.oura])
        #expect(model.notice?.title == "Oura disconnected")
        #expect(model.state.value?.first?.status == .disconnected)
        #expect(model.isDisconnecting == nil)
    }

    @Test func disconnectKeepsLocalStateWhenRefreshFails() async throws {
        let service = fakeSettingsService()
        let connected = try SettingsFixtures.makeConnection(provider: .oura, status: .connected)
        service.connectionsResults = [.offline]
        service.deleteConnectionResult = .success(EmptyResponse())
        let model = makeModel(service: service, state: .content([connected], isStale: false))

        await model.disconnect(provider: .oura)

        #expect(service.deletedProviders == [.oura])
        #expect(model.notice?.title == "Oura disconnected")
        #expect(model.actionError == nil)
        #expect(model.state.value?.first?.status == .disconnected)
        #expect(model.state.value?.first?.provider == .oura)
    }

    @Test func disconnectMapsErrors() async throws {
        let service = fakeSettingsService()
        let connected = try SettingsFixtures.makeConnection(provider: .oura, status: .connected)
        let model = makeModel(service: service, state: .content([connected], isStale: false))
        service.deleteConnectionResult = .failure(APIError(code: .notFound, message: "No"))
        await model.disconnect(provider: .oura)
        #expect(model.actionError == .api(.notFound))

        service.deleteConnectionResult = .offline
        await model.disconnect(provider: .oura)
        #expect(model.actionError == .offline)
    }

    @Test func healthAccessAndSyncUpdateState() async {
        let health = FakeSettingsHealth()
        health.authorizationState = .authorized
        let accessModel = makeModel(service: fakeSettingsService(), health: health)
        await accessModel.requestHealthAccess()
        #expect(health.requestCount == 1)
        #expect(accessModel.health.authorization == .authorized)
        #expect(!accessModel.isRequestingHealth)

        health.statusInfo = SettingsHealthInfo(authorization: .authorized, lastSyncAt: fixedSettingsDate)
        let syncModel = makeModel(service: fakeSettingsService(), health: health)
        health.syncResult = .success(fixedSettingsDate)
        await syncModel.syncHealthNow()
        #expect(health.syncCount == 1)
        #expect(syncModel.health.lastSyncAt == fixedSettingsDate)
        #expect(syncModel.notice?.title == "Apple Health synced")
        #expect(!syncModel.isSyncingHealth)
    }

    @Test func healthSyncFailureSetsError() async {
        let health = FakeSettingsHealth()
        health.syncResult = .failure(.message("Allow Apple Health access first."))
        let model = makeModel(service: fakeSettingsService(), health: health)
        await model.syncHealthNow()
        #expect(model.actionError == .message("Allow Apple Health access first."))
        #expect(model.notice == nil)
    }

    @Test func fileImportValidatesAndUploads() async throws {
        let service = fakeSettingsService()
        service.importResult = .success(JobAcceptedResponse(jobId: "job-1"))
        let model = makeModel(service: service, state: .empty)
        let unsupported = await model.importFile(filename: "notes.txt", data: Data("x".utf8))
        #expect(!unsupported)
        #expect(model.importError?.message == "Choose a FIT, GPX or TCX file.")
        let empty = await model.importFile(filename: "ride.fit", data: Data())
        #expect(!empty)
        #expect(model.importError?.message == "That file is empty.")

        let uploaded = await model.importFile(filename: "ride.FIT", data: Data("fit-data".utf8))
        #expect(uploaded)
        #expect(service.importBodies.count == 1)
        let body = try #require(service.importBodies.first)
        #expect(body.filename == "ride.FIT")
        #expect(body.format == .fit)
        #expect(body.contentBase64 == Data("fit-data".utf8).base64EncodedString())
        #expect(model.importMessage?.contains("ride.FIT") == true)
        #expect(model.importError == nil)
        #expect(!model.isImporting)
    }

    @Test func fileImportMapsFailureAndOffline() async {
        let service = fakeSettingsService()
        let model = makeModel(service: service, state: .empty)
        service.importResult = .failure(APIError(code: .payloadTooLarge, message: "Big"))
        let failed = await model.importFile(filename: "ride.gpx", data: Data("x".utf8))
        #expect(!failed)
        #expect(model.importError == .api(.payloadTooLarge))

        service.importResult = .offline
        let offline = await model.importFile(filename: "ride.tcx", data: Data("x".utf8))
        #expect(!offline)
        #expect(model.importError == .offline)

        model.fileReadFailed()
        #expect(model.importError?.message == "Couldn't read that file. Choose it again.")
        model.dismissImportError()
        #expect(model.importError == nil)
    }

    @Test func dismissMethodsClearMessages() async throws {
        let service = fakeSettingsService()
        service.startConnectionResult = .offline
        let model = makeModel(service: service, state: .empty)
        _ = await model.beginConnect(provider: .oura)
        #expect(model.actionError == .offline)
        model.dismissActionError()
        #expect(model.actionError == nil)
        model.connectionCancelled()
        #expect(model.notice != nil)
        model.dismissNotice()
        #expect(model.notice == nil)
    }
}
