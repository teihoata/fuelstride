import Foundation
import Testing
@testable import FuelstrideKit

@MainActor
@Suite struct ConnectSourcesViewModelTests {
    private func makeModel(
        connections: StubConnectionsService,
        health: StubHealthSource = StubHealthSource(),
        progress: OnboardingProgress = OnboardingProgress(currentStep: .connectSources),
        store: InMemoryOnboardingProgressStore? = nil
    ) -> (ConnectSourcesViewModel, InMemoryOnboardingProgressStore) {
        let progressStore = store ?? InMemoryOnboardingProgressStore(progress: progress)
        let model = ConnectSourcesViewModel(
            connections: connections,
            health: health,
            store: progressStore,
            initialProgress: progress
        )
        return (model, progressStore)
    }

    @Test func loadingKeepsOnlyAvailableCloudProvidersInCatalogOrder() async throws {
        let items = [
            try makeConnection(provider: .withings, available: true),
            try makeConnection(provider: .garmin, available: false),
            try makeConnection(provider: .oura, status: .connected, available: true),
            try makeConnection(provider: .appleHealth, status: .connected, available: true),
            try makeConnection(provider: .strava, available: true)
        ]
        let page = ConnectionListResponse(items: items, nextCursor: nil)
        let connections = StubConnectionsService(listResult: .success(page))
        let (model, store) = makeModel(connections: connections)
        await model.loadConnections()

        #expect(model.connectionsState == .loaded([
            try makeConnection(provider: .oura, status: .connected, available: true),
            try makeConnection(provider: .withings, available: true),
            try makeConnection(provider: .strava, available: true)
        ]))
        #expect(model.availableConnections.map(\.provider) == [.oura, .withings, .strava])
        let saved = try #require(store.load())
        #expect(saved.availableProviders == [.oura, .withings, .strava])
        #expect(saved.connectedProviders == [.oura])
        #expect(await connections.listCalls == 1)
    }

    @Test func noAvailableProvidersShowsTheEmptyState() async throws {
        let items = [
            try makeConnection(provider: .garmin, available: false),
            try makeConnection(provider: .appleHealth, available: true)
        ]
        let page = ConnectionListResponse(items: items, nextCursor: nil)
        let connections = StubConnectionsService(listResult: .success(page))
        let (model, store) = makeModel(connections: connections)
        await model.loadConnections()
        #expect(model.connectionsState == .empty)
        #expect(model.availableConnections.isEmpty)
        #expect(store.load()?.availableProviders.isEmpty == true)

        let emptyPage = ConnectionListResponse(items: [], nextCursor: nil)
        await connections.set(listResult: .success(emptyPage))
        await model.loadConnections()
        #expect(model.connectionsState == .empty)
    }

    @Test func offlineAndAPIErrorsHaveStatesAndCanRetry() async throws {
        let connections = StubConnectionsService(listResult: .offline)
        let (model, _) = makeModel(connections: connections)
        await model.loadConnections()
        #expect(model.connectionsState == .offline)

        await connections.set(listResult: .failure(stubAPIError(.upstreamError)))
        await model.loadConnections()
        #expect(model.connectionsState == .error(.api(.upstreamError)))
        if case .error(let error) = model.connectionsState {
            #expect(error.message == "Something went wrong on our side. Try again.")
        }

        let page = ConnectionListResponse(
            items: [try makeConnection(provider: .oura, available: true)],
            nextCursor: nil
        )
        await connections.set(listResult: .success(page))
        await model.loadConnections()
        #expect(model.availableConnections.map(\.provider) == [.oura])
    }

    @Test func loadingStateAndLoadIfNeeded() async throws {
        let page = ConnectionListResponse(
            items: [try makeConnection(provider: .polar, available: true)],
            nextCursor: nil
        )
        let connections = StubConnectionsService(
            listResult: .success(page),
            delayNanoseconds: 80_000_000
        )
        let (model, _) = makeModel(connections: connections)
        #expect(model.connectionsState == .idle)
        let task = Task { await model.loadConnectionsIfNeeded() }
        try? await Task.sleep(nanoseconds: 20_000_000)
        #expect(model.connectionsState == .loading)
        await task.value
        #expect(model.availableConnections.map(\.provider) == [.polar])
        await model.loadConnectionsIfNeeded()
        #expect(await connections.listCalls == 1)
    }

    @Test func connectingReturnsTheBrowserURLAndRecordsLoading() async throws {
        let start = try onboardingFixture("start-connection.response.json", as: ConnectionStartResponse.self)
        let connections = StubConnectionsService(startResult: .success(start))
        let (model, _) = makeModel(connections: connections)
        let url = await model.connect(provider: .oura)
        #expect(url?.absoluteString == start.authorizationUrl)
        #expect(model.authorizationURL == url)
        #expect(model.actionMessage == "Finish connecting Oura in your browser, then tap Check again.")
        #expect(model.actionError == nil)
        #expect(await connections.startedProviders == [.oura])
    }

    @Test func connectingShowsLoadingAndFailures() async throws {
        let start = try onboardingFixture("start-connection.response.json", as: ConnectionStartResponse.self)
        let connections = StubConnectionsService(
            startResult: .success(start),
            delayNanoseconds: 80_000_000
        )
        let (model, _) = makeModel(connections: connections)
        let task = Task { await model.connect(provider: .whoop) }
        try? await Task.sleep(nanoseconds: 20_000_000)
        #expect(model.isConnecting == .whoop)
        _ = await task.value
        #expect(model.isConnecting == nil)

        await connections.set(startResult: .failure(stubAPIError(.featureUnavailable)))
        let failed = await model.connect(provider: .whoop)
        #expect(failed == nil)
        #expect(model.actionError == .api(.featureUnavailable))
        #expect(model.actionMessage == nil)

        await connections.set(startResult: .offline)
        let offline = await model.connect(provider: .garmin)
        #expect(offline == nil)
        #expect(model.actionError == .offline)

        let badLink = ConnectionStartResponse(authorizationUrl: "", state: "s")
        await connections.set(startResult: .success(badLink))
        let invalid = await model.connect(provider: .garmin)
        #expect(invalid == nil)
        #expect(model.actionError == .custom("The connection link was invalid. Try again."))
    }

    @Test func continuingSavesTheNextStep() async throws {
        let (model, store) = makeModel(connections: StubConnectionsService())
        #expect(model.continueToConsent())
        let saved = try #require(store.load())
        #expect(saved.currentStep == .aiConsent)
    }
}
