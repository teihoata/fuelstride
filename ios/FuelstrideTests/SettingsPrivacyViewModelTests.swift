import Foundation
import Testing
@testable import Fuelstride
@testable import FuelstrideKit

@MainActor
@Suite struct SettingsPrivacyViewModelTests {
    private func makeModel(
        service: FakeSettingsService,
        directory: URL = FileManager.default.temporaryDirectory,
        state: SettingsScreenState<SettingsPrivacyContent>? = nil
    ) -> SettingsPrivacyViewModel {
        SettingsPrivacyViewModel(
            services: service,
            fileDirectory: directory,
            now: fixedSettingsNow,
            initialState: state
        )
    }

    @Test func loadBuildsSourcesFromConsentAndConnections() async throws {
        let service = fakeSettingsService()
        service.consentResult = .success(
            try SettingsFixtures.makeConsent(
                aiProcessing: true,
                aiSources: [.appleHealth, .oura, .withings, .strava]
            )
        )
        let connections = [
            try SettingsFixtures.makeConnection(provider: .oura, status: .connected),
            try SettingsFixtures.makeConnection(provider: .strava, status: .connected),
            try SettingsFixtures.makeConnection(provider: .garmin, status: .disconnected)
        ]
        service.connectionsResults = [.success(SettingsFixtures.makeConnections(connections))]
        let model = makeModel(service: service)
        #expect(model.state == .loading)

        await model.loadIfNeeded()

        #expect(model.aiProcessing)
        #expect(model.sources == [.appleHealth, .oura, .withings])
        #expect(model.selectedSources == [.appleHealth, .oura, .withings])
        #expect(model.withheldSources == [.strava])
        guard case .content(let content, let isStale) = model.state else {
            Issue.record("Expected content")
            return
        }
        #expect(!isStale)
        #expect(content.aiProcessing)
        #expect(content.withheldSources == [.strava])
    }

    @Test func loadIgnoresConnectionFailureWhenConsentLoads() async throws {
        let service = fakeSettingsService()
        service.consentResult = .success(try SettingsFixtures.makeConsent(aiSources: [.appleHealth]))
        service.connectionsResults = [.offline]
        let model = makeModel(service: service)
        await model.load()
        #expect(model.sources == [.appleHealth])
        guard case .content = model.state else {
            Issue.record("Expected content")
            return
        }
    }

    @Test func loadMapsConsentErrorsAndOffline() async {
        let service = fakeSettingsService()
        service.consentResult = .failure(APIError(code: .internalError, message: "No"))
        service.connectionsResults = [.offline]
        let model = makeModel(service: service)
        await model.load()
        #expect(model.state == .error(.api(.internalError)))

        service.consentResult = .offline
        await model.load()
        #expect(model.state == .error(.offline))
    }

    @Test func initialStatesCoverContentAndEmpty() {
        let content = SettingsPrivacyContent(
            aiProcessing: false,
            availableSources: [.appleHealth],
            selectedSources: [],
            withheldSources: []
        )
        let model = makeModel(
            service: fakeSettingsService(),
            state: .content(content, isStale: true)
        )
        #expect(model.state.isStale)
        #expect(!model.aiProcessing)
        #expect(model.sources == [.appleHealth])

        let empty = makeModel(service: fakeSettingsService(), state: .empty)
        #expect(empty.state == .empty)
    }

    @Test func togglesUpdateDraftAndClearValidation() async throws {
        let service = fakeSettingsService()
        service.consentResult = .success(try SettingsFixtures.makeConsent())
        service.connectionsResults = [.success(SettingsFixtures.makeConnections([]))]
        let model = makeModel(service: service)
        await model.load()
        model.setSource(.appleHealth, isOn: false)
        model.setSource(.oura, isOn: false)
        model.setSource(.manual, isOn: true)
        #expect(!model.isSelected(.appleHealth))
        #expect(model.selectedSources.isEmpty)
        let saved = await model.saveConsent()
        #expect(!saved)
        #expect(model.validationMessage != nil)
        #expect(service.updateConsentBodies.isEmpty)

        model.setAIProcessing(false)
        #expect(model.validationMessage == nil)
        #expect(!model.aiProcessing)
    }

    @Test func saveConsentSendsSelectedSourcesInOrder() async throws {
        let service = fakeSettingsService()
        service.consentResult = .success(try SettingsFixtures.makeConsent())
        service.connectionsResults = [.success(SettingsFixtures.makeConnections([]))]
        let model = makeModel(service: service)
        await model.load()
        service.updateConsentResult = .success(
            try SettingsFixtures.makeConsent(aiProcessing: true, aiSources: [.appleHealth, .oura])
        )
        let saved = await model.saveConsent()
        #expect(saved)
        let body = try #require(service.updateConsentBodies.first)
        #expect(body.aiProcessing)
        #expect(body.aiSources == [.appleHealth, .oura])
        #expect(model.notice?.title == "AI settings saved")
        #expect(model.saveError == nil)
        #expect(!model.isSaving)
    }

    @Test func savingAIOffSendsNoSourcesAndClearsSelection() async throws {
        let service = fakeSettingsService()
        service.consentResult = .success(try SettingsFixtures.makeConsent())
        service.connectionsResults = [.success(SettingsFixtures.makeConnections([]))]
        let model = makeModel(service: service)
        await model.load()
        model.setAIProcessing(false)
        service.updateConsentResult = .success(
            try SettingsFixtures.makeConsent(aiProcessing: false, aiSources: [])
        )
        let saved = await model.saveConsent()
        #expect(saved)
        let body = try #require(service.updateConsentBodies.first)
        #expect(!body.aiProcessing)
        #expect(body.aiSources.isEmpty)
        #expect(model.selectedSources.isEmpty)
        #expect(!model.aiProcessing)
    }

    @Test func saveConsentMapsErrors() async throws {
        let service = fakeSettingsService()
        service.consentResult = .success(try SettingsFixtures.makeConsent())
        service.connectionsResults = [.success(SettingsFixtures.makeConnections([]))]
        let model = makeModel(service: service)
        await model.load()
        service.updateConsentResult = .failure(APIError(code: .rateLimited, message: "Slow"))
        let failed = await model.saveConsent()
        #expect(!failed)
        #expect(model.saveError == .api(.rateLimited))

        service.updateConsentResult = .offline
        let offline = await model.saveConsent()
        #expect(!offline)
        #expect(model.saveError == .offline)
    }

    @Test func exportWritesJSONFileForSharing() async throws {
        let directory = FileManager.default.temporaryDirectory
            .appendingPathComponent("SettingsPrivacyExport-\(UUID().uuidString)")
        try FileManager.default.createDirectory(at: directory, withIntermediateDirectories: true)
        defer { try? FileManager.default.removeItem(at: directory) }
        let service = fakeSettingsService()
        let response = try SettingsFixtures.makeExport()
        service.exportResult = .success(response)
        let model = makeModel(service: service, directory: directory)

        await model.exportData()

        let file = try #require(model.exportFile)
        #expect(file.name == "fuelstride-export-2026-12-21.json")
        #expect(file.url.lastPathComponent == file.name)
        let text = try String(contentsOf: file.url, encoding: .utf8)
        let decoded = try settingsDecode(AccountExportResponse.self, text)
        #expect(decoded == response)
        #expect(model.notice?.title == "Export ready")
        #expect(model.exportError == nil)
        #expect(!model.isExporting)

        model.dismissExport()
        #expect(model.exportFile == nil)
    }

    @Test func exportMapsErrorsAndWriteFailure() async throws {
        let service = fakeSettingsService()
        let model = makeModel(service: service)
        service.exportResult = .failure(APIError(code: .internalError, message: "No"))
        await model.exportData()
        #expect(model.exportError == .api(.internalError))
        #expect(model.exportFile == nil)

        service.exportResult = .offline
        await model.exportData()
        #expect(model.exportError == .offline)

        service.exportResult = .success(try SettingsFixtures.makeExport())
        let missing = FileManager.default.temporaryDirectory
            .appendingPathComponent("SettingsPrivacyMissing-\(UUID().uuidString)")
        let failing = makeModel(service: service, directory: missing)
        await failing.exportData()
        #expect(failing.exportError == .message("Couldn't save the export file. Try again."))
        #expect(failing.exportFile == nil)
    }

    @Test func deleteDataRequiresConfirmation() async throws {
        let service = fakeSettingsService()
        service.consentResult = .success(try SettingsFixtures.makeConsent())
        service.connectionsResults = [.success(SettingsFixtures.makeConnections([]))]
        var signedOut = 0
        let model = SettingsPrivacyViewModel(
            services: service,
            onSignOut: { signedOut += 1 },
            now: fixedSettingsNow
        )
        await model.load()
        model.requestDeleteData()
        #expect(model.isShowingDeleteConfirmation)
        model.cancelDeleteData()
        #expect(!model.isShowingDeleteConfirmation)
        #expect(service.deleteAccountCalls == 0)

        model.requestDeleteData()
        let deleted = await model.confirmDeleteData()
        #expect(deleted)
        #expect(service.deleteAccountCalls == 1)
        #expect(service.clearSessionCalls == 1)
        #expect(signedOut == 1)
        #expect(!model.isDeleting)
    }

    @Test func deleteDataFailureKeepsTheSession() async {
        let service = fakeSettingsService()
        service.deleteAccountResult = .failure(APIError(code: .internalError, message: "No"))
        var signedOut = 0
        let onSignOut: @MainActor () -> Void = { signedOut += 1 }
        let model = SettingsPrivacyViewModel(services: service, onSignOut: onSignOut)
        let deleted = await model.confirmDeleteData()
        #expect(!deleted)
        #expect(model.deleteError == .api(.internalError))
        #expect(signedOut == 0)

        service.deleteAccountResult = .offline
        let offline = await model.confirmDeleteData()
        #expect(!offline)
        #expect(model.deleteError == .offline)
        #expect(service.deleteAccountCalls == 2)
        #expect(signedOut == 0)
    }
}
