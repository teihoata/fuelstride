import Foundation
import Testing
import FuelstrideDesign
@testable import Fuelstride
@testable import FuelstrideKit

@MainActor
@Suite struct SettingsAppearanceViewModelTests {
    @Test func loadsEnergyUnit() async throws {
        let service = fakeSettingsService()
        service.meResult = .success(try SettingsFixtures.makeMe(energyUnit: .kcal))
        let theme = settingsTheme()
        let model = SettingsAppearanceViewModel(services: service, theme: theme)
        #expect(model.state == .loading)

        await model.loadIfNeeded()

        #expect(model.state == .content(SettingsAppearanceContent(energyUnit: .kcal), isStale: false))
        #expect(model.appearance == .system)
        #expect(model.seed == .brand)
    }

    @Test func loadMapsErrorsAndOffline() async {
        let service = fakeSettingsService()
        let model = SettingsAppearanceViewModel(services: service, theme: settingsTheme())
        service.meResult = .failure(APIError(code: .internalError, message: "No"))
        await model.load()
        #expect(model.state == .error(.api(.internalError)))

        service.meResult = .offline
        await model.load()
        #expect(model.state == .error(.offline))
    }

    @Test func initialStatesCoverSavedAndEmpty() {
        let content = SettingsAppearanceContent(energyUnit: .kJ)
        let saved = SettingsAppearanceViewModel(
            services: fakeSettingsService(),
            theme: settingsTheme(),
            initialState: .content(content, isStale: true)
        )
        #expect(saved.state.isStale)
        #expect(saved.state.value == content)

        let empty = SettingsAppearanceViewModel(
            services: fakeSettingsService(),
            theme: settingsTheme(),
            initialState: .empty
        )
        #expect(empty.state == .empty)
    }

    @Test func appearanceAndSeedApplyLiveAndPersist() throws {
        let suite = "SettingsAppearanceTests.\(UUID().uuidString)"
        let defaults = try #require(UserDefaults(suiteName: suite))
        defer { defaults.removePersistentDomain(forName: suite) }
        let theme = ThemeSettings(store: AppearanceStore(defaults: defaults))
        let model = SettingsAppearanceViewModel(
            services: fakeSettingsService(),
            theme: theme,
            initialState: .content(SettingsAppearanceContent(energyUnit: .kJ), isStale: false)
        )

        model.setAppearance(.dark)
        model.setSeed(.ocean)
        #expect(model.appearance == .dark)
        #expect(theme.appearance == .dark)
        #expect(model.seed == .ocean)
        #expect(theme.seed == .ocean)

        let reloaded = ThemeSettings(store: AppearanceStore(defaults: defaults))
        #expect(reloaded.appearance == .dark)
        #expect(reloaded.seed == .ocean)
    }

    @Test func changingEnergyUnitSavesAndUpdatesState() async throws {
        let service = fakeSettingsService()
        service.updateMeResult = .success(try SettingsFixtures.makeMe(energyUnit: .kcal))
        let model = SettingsAppearanceViewModel(
            services: service,
            theme: settingsTheme(),
            initialState: .content(SettingsAppearanceContent(energyUnit: .kJ), isStale: false)
        )
        let saved = await model.setEnergyUnit(.kcal)
        #expect(saved)
        let body = try #require(service.updateMeBodies.first)
        #expect(body.energyUnit == .kcal)
        #expect(model.state.value?.energyUnit == .kcal)
        #expect(model.notice?.title == "Energy unit saved")
        #expect(model.actionError == nil)
        #expect(!model.isSavingEnergyUnit)
    }

    @Test func sameEnergyUnitDoesNotCallTheAPI() async {
        let service = fakeSettingsService()
        let model = SettingsAppearanceViewModel(
            services: service,
            theme: settingsTheme(),
            initialState: .content(SettingsAppearanceContent(energyUnit: .kJ), isStale: false)
        )
        let saved = await model.setEnergyUnit(.kJ)
        #expect(saved)
        #expect(service.updateMeBodies.isEmpty)
    }

    @Test func energyUnitFailureRollsBack() async throws {
        let service = fakeSettingsService()
        service.updateMeResult = .failure(APIError(code: .validationError, message: "No"))
        let model = SettingsAppearanceViewModel(
            services: service,
            theme: settingsTheme(),
            initialState: .content(SettingsAppearanceContent(energyUnit: .kJ), isStale: false)
        )
        let failed = await model.setEnergyUnit(.kcal)
        #expect(!failed)
        #expect(model.state.value?.energyUnit == .kJ)
        #expect(model.actionError == .api(.validationError))
        #expect(model.notice == nil)

        service.updateMeResult = .offline
        let offline = await model.setEnergyUnit(.kcal)
        #expect(!offline)
        #expect(model.state.value?.energyUnit == .kJ)
        #expect(model.actionError == .offline)
    }

    @Test func energyUnitNeedsLoadedContent() async {
        let service = fakeSettingsService()
        let model = SettingsAppearanceViewModel(services: service, theme: settingsTheme())
        let saved = await model.setEnergyUnit(.kcal)
        #expect(!saved)
        #expect(service.updateMeBodies.isEmpty)
    }

    @Test func dismissNoticeClearsIt() async throws {
        let service = fakeSettingsService()
        service.updateMeResult = .success(try SettingsFixtures.makeMe(energyUnit: .kcal))
        let model = SettingsAppearanceViewModel(
            services: service,
            theme: settingsTheme(),
            initialState: .content(SettingsAppearanceContent(energyUnit: .kJ), isStale: false)
        )
        _ = await model.setEnergyUnit(.kcal)
        #expect(model.notice != nil)
        model.dismissNotice()
        #expect(model.notice == nil)
    }
}
