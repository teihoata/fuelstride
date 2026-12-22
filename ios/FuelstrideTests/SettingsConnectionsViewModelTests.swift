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

        service.startConnectionResult = .success(
            try SettingsFixtures.makeConnectionStart(url: "fuelstride://connections/callback")
        )
        let nonWeb = await model.beginConnect(provider: .oura)
        #expect(nonWeb == nil)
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

    /// A model waiting on the browser for Oura, with the server's list answering `reload` afterwards.
    private func pendingModel(
        reload: APIResult<ConnectionListResponse> = .offline
    ) async throws -> (SettingsConnectionsViewModel, FakeSettingsService) {
        let service = fakeSettingsService()
        service.startConnectionResult = .success(try SettingsFixtures.makeConnectionStart())
        service.connectionsResults = [reload]
        let initial = try SettingsFixtures.makeConnection(provider: .oura)
        let model = makeModel(service: service, state: .content([initial], isStale: false))
        _ = await model.beginConnect(provider: .oura)
        return (model, service)
    }

    private func list(_ status: ConnectionStatus) throws -> APIResult<ConnectionListResponse> {
        let connection = try SettingsFixtures.makeConnection(provider: .oura, status: status)
        return .success(SettingsFixtures.makeConnections([connection]))
    }

    private func handle(_ callback: String, _ model: SettingsConnectionsViewModel) async throws {
        await model.handleCallback(try SettingsFixtures.url(callback))
    }

    @Test func cancellingConnectionClearsPendingRequest() async throws {
        let (model, _) = try await pendingModel()
        model.connectionCancelled()
        #expect(model.pendingAuthorization == nil)
        #expect(model.notice?.title == "Connection cancelled")
        #expect(model.actionError == nil)
    }

    @Test func connectedCallbackReloadsAndShowsTheProviderConnected() async throws {
        let (model, _) = try await pendingModel(reload: try list(.connected))
        try await handle(SettingsFixtures.connectedCallback, model)
        #expect(model.pendingAuthorization == nil)
        #expect(model.state.value?.first?.status == .connected)
        #expect(model.notice?.title == "Oura is connected")
        #expect(model.actionError == nil)
        #expect(!model.isCompletingConnection)
    }

    @Test func connectedCallbackTheServerDoesNotConfirmIsNotShownAsConnected() async throws {
        let (model, _) = try await pendingModel(reload: try list(.disconnected))
        try await handle(SettingsFixtures.connectedCallback, model)
        #expect(model.notice == nil)
        #expect(model.actionError == .message("Couldn't connect Oura. Try again."))
    }

    @Test func connectedCallbackStillReportsSuccessWhenTheReloadFails() async throws {
        let (model, _) = try await pendingModel(reload: .offline)
        try await handle(SettingsFixtures.connectedCallback, model)
        #expect(model.notice?.title == "Oura is connected")
        #expect(model.actionError == .offline)
        #expect(model.state.value?.map(\.provider) == [.oura])
    }

    @Test func errorCallbackShowsAPlainMessageAndAllowsAnotherTry() async throws {
        let (model, service) = try await pendingModel()
        try await handle(SettingsFixtures.errorCallback, model)
        #expect(model.actionError == .message("Couldn't connect Oura. Try again."))
        #expect(model.notice == nil)
        let retry = await model.beginConnect(provider: .oura)
        #expect(retry != nil)
        #expect(service.startedProviders == [.oura, .oura])
    }

    @Test func callbackForAnotherProviderOrUnknownStatusIsRefused() async throws {
        let refused: [(String, SettingsCallbackError)] = [
            (SettingsFixtures.wrongProviderCallback, .wrongProvider),
            (SettingsFixtures.unknownStatusCallback, .unknownStatus)
        ]
        for (callback, error) in refused {
            let (model, _) = try await pendingModel(reload: try list(.connected))
            try await handle(callback, model)
            #expect(model.actionError == .message(error.message))
            #expect(model.notice == nil)
            #expect(model.pendingAuthorization == nil)
            #expect(model.state.value?.first?.status == .disconnected)
        }
    }

    @Test func callbackWithoutPendingRequestFails() async throws {
        let model = makeModel(service: fakeSettingsService(), state: .empty)
        try await handle(SettingsFixtures.connectedCallback, model)
        #expect(model.actionError != nil)
        #expect(model.notice == nil)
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
}
