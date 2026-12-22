import Foundation
import Testing
@testable import Fuelstride
@testable import FuelstrideKit

@MainActor
@Suite struct SettingsRootViewModelTests {
    private func makeModel(
        service: FakeSettingsService,
        initialState: SettingsScreenState<SettingsRootContent>? = nil
    ) -> SettingsRootViewModel {
        SettingsRootViewModel(
            services: service,
            healthService: FakeSettingsHealth(),
            theme: settingsTheme(),
            mcpEndpoint: "http://localhost:8787/mcp",
            initialState: initialState
        )
    }

    @Test func startsLoadingAndLoadsContent() async throws {
        let service = fakeSettingsService()
        service.meResult = .success(try SettingsFixtures.makeMe())
        let model = makeModel(service: service)
        #expect(model.state == .loading)

        await model.loadIfNeeded()

        guard case .content(let content, let isStale) = model.state else {
            Issue.record("Expected content")
            return
        }
        #expect(!isStale)
        #expect(content.email == "alex.tane@example.test")
        #expect(content.displayName == "Alex Tane")
        #expect(!content.connectionsSummary.isEmpty)

        await model.loadIfNeeded()
        guard case .content = model.state else {
            Issue.record("Expected content to remain loaded")
            return
        }
    }

    @Test func loadMapsApiFailureAndOffline() async {
        let apiService = fakeSettingsService()
        apiService.meResult = .failure(APIError(code: .internalError, message: "Server error"))
        let apiModel = makeModel(service: apiService)
        await apiModel.load()
        #expect(apiModel.state == .error(.api(.internalError)))

        let offlineService = fakeSettingsService()
        offlineService.meResult = .offline
        let offlineModel = makeModel(service: offlineService)
        await offlineModel.load()
        #expect(offlineModel.state == .error(.offline))
    }

    @Test func reloadShowsErrorAfterContent() async throws {
        let service = fakeSettingsService()
        service.meResult = .success(try SettingsFixtures.makeMe())
        let model = makeModel(service: service)
        await model.load()
        service.meResult = .offline
        await model.load()
        #expect(model.state == .error(.offline))
    }

    @Test func initialStatesCoverSavedEmptyAndError() {
        let service = fakeSettingsService()
        let staleContent = SettingsRootContent(email: "a@example.test", displayName: nil)
        let stale = makeModel(
            service: service,
            initialState: .content(staleContent, isStale: true)
        )
        #expect(stale.state.isStale)
        #expect(stale.state.value == staleContent)

        let empty = makeModel(service: service, initialState: .empty)
        #expect(empty.state == .empty)

        let failed = makeModel(service: service, initialState: .error(.offline))
        #expect(failed.state == .error(.offline))
    }

    @Test func factoriesShareDependencies() {
        let service = fakeSettingsService()
        let model = makeModel(service: service)
        #expect(model.makeAccountModel().state == .loading)
        #expect(model.makeConnectionsModel().state == .loading)
        #expect(model.makeAiKeyModel().loadState == .loading)
        #expect(model.makePrivacyModel().state == .loading)
        #expect(model.makeAgentsModel().state == .loading)
        #expect(model.makeAppearanceModel().state == .loading)
        #expect(!model.aboutContent.versionText.isEmpty)
    }
}
