import Foundation
import FuelstrideDesign
import FuelstrideKit
import Observation

/// Drives the Appearance screen: live theme choices and the energy unit.
@MainActor
@Observable
final class SettingsAppearanceViewModel {
    @ObservationIgnored let theme: ThemeSettings
    @ObservationIgnored private let services: any SettingsService
    @ObservationIgnored private var hasLoaded: Bool

    private(set) var state: SettingsScreenState<SettingsAppearanceContent>
    private(set) var appearance: Appearance
    private(set) var seed: GeneratedTokens.Seed
    private(set) var isSavingEnergyUnit = false
    private(set) var actionError: SettingsError?
    private(set) var notice: SettingsNotice?

    init(
        services: any SettingsService,
        theme: ThemeSettings,
        initialState: SettingsScreenState<SettingsAppearanceContent>? = nil
    ) {
        self.services = services
        self.theme = theme
        self.state = initialState ?? .loading
        self.appearance = theme.appearance
        self.seed = theme.seed
        self.hasLoaded = initialState != nil
    }

    func loadIfNeeded() async {
        guard !hasLoaded else { return }
        await load()
    }

    func load() async {
        hasLoaded = true
        state = .loading
        actionError = nil
        let result = await services.getMe()
        switch result {
        case .success(let response):
            state = .content(
                SettingsAppearanceContent(energyUnit: response.profile.energyUnit),
                isStale: false
            )
        case .failure(let error):
            state = .error(.api(error.code))
        case .offline:
            state = .error(.offline)
        }
    }

    /// Applies the appearance choice to the whole app immediately.
    func setAppearance(_ choice: Appearance) {
        appearance = choice
        theme.appearance = choice
    }

    /// Applies the seed colour to the whole app immediately.
    func setSeed(_ choice: GeneratedTokens.Seed) {
        seed = choice
        theme.seed = choice
    }

    /// Saves the energy unit choice. Applies immediately and rolls back on failure.
    @discardableResult
    func setEnergyUnit(_ unit: EnergyUnit) async -> Bool {
        guard !isSavingEnergyUnit else { return false }
        guard let current = state.value else { return false }
        guard current.energyUnit != unit else { return true }
        let previous = current.energyUnit
        state = .content(SettingsAppearanceContent(energyUnit: unit), isStale: false)
        actionError = nil
        notice = nil
        isSavingEnergyUnit = true
        defer { isSavingEnergyUnit = false }
        switch await services.updateMe(UpdateMeBody(energyUnit: unit)) {
        case .success(let response):
            state = .content(
                SettingsAppearanceContent(energyUnit: response.profile.energyUnit),
                isStale: false
            )
            notice = SettingsNotice(
                kind: .success,
                title: "Energy unit saved",
                message: "Nutrition and training figures now show in \(SettingsLabels.energyUnit(unit))."
            )
            return true
        case .failure(let error):
            state = .content(SettingsAppearanceContent(energyUnit: previous), isStale: false)
            actionError = .api(error.code)
            return false
        case .offline:
            state = .content(SettingsAppearanceContent(energyUnit: previous), isStale: false)
            actionError = .offline
            return false
        }
    }

    func dismissNotice() {
        notice = nil
    }
}
