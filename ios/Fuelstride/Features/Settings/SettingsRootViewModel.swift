import Foundation
import FuelstrideDesign
import FuelstrideKit
import Observation

/// Drives the Settings root list and builds each detail screen's view model.
@MainActor
@Observable
final class SettingsRootViewModel {
    @ObservationIgnored let services: any SettingsService
    @ObservationIgnored let healthService: any SettingsHealthService
    @ObservationIgnored let theme: ThemeSettings
    @ObservationIgnored let mcpEndpoint: String
    @ObservationIgnored let onSignOut: @MainActor () -> Void
    @ObservationIgnored let mealPreferences: (any MealPreferencesServicing)?
    @ObservationIgnored private var hasLoaded: Bool
    @ObservationIgnored private let savedAccount: (@Sendable () async -> MeResponse?)?

    private(set) var state: SettingsScreenState<SettingsRootContent>

    init(
        services: any SettingsService,
        healthService: any SettingsHealthService,
        theme: ThemeSettings,
        mcpEndpoint: String,
        onSignOut: @escaping @MainActor () -> Void = {},
        initialState: SettingsScreenState<SettingsRootContent>? = nil,
        mealPreferences: (any MealPreferencesServicing)? = nil,
        savedAccount: (@Sendable () async -> MeResponse?)? = nil
    ) {
        self.savedAccount = savedAccount
        self.mealPreferences = mealPreferences
        self.services = services
        self.healthService = healthService
        self.theme = theme
        self.mcpEndpoint = mcpEndpoint
        self.onSignOut = onSignOut
        self.state = initialState ?? .loading
        self.hasLoaded = initialState != nil
    }

    func loadIfNeeded() async {
        guard !hasLoaded else { return }
        await load()
    }

    func load() async {
        hasLoaded = true
        state = .loading
        let result = await services.getMe()
        switch result {
        case .success(let response):
            state = .content(
                SettingsRootContent(
                    email: response.user.email,
                    displayName: response.profile.displayName
                ),
                isStale: false
            )
        case .failure(let error):
            state = .error(.api(error.code))
        case .offline:
            if let response = await savedAccount?() {
                state = .content(
                    SettingsRootContent(
                        email: response.user.email,
                        displayName: response.profile.displayName
                    ),
                    isStale: true
                )
            } else {
                state = .error(.offline)
            }
        }
    }

    var aboutContent: SettingsAboutContent {
        SettingsAboutContent.current()
    }

    func makeAccountModel() -> SettingsAccountViewModel {
        SettingsAccountViewModel(
            services: services,
            onSignOut: onSignOut,
            mealPreferences: mealPreferences,
            savedAccount: savedAccount
        )
    }

    func makeConnectionsModel() -> SettingsConnectionsViewModel {
        SettingsConnectionsViewModel(services: services, healthService: healthService)
    }

    func makeAiKeyModel() -> AiKeySettingsViewModel {
        AiKeySettingsViewModel(service: services as any AiKeyServicing)
    }

    func makePrivacyModel() -> SettingsPrivacyViewModel {
        SettingsPrivacyViewModel(services: services, onSignOut: onSignOut)
    }

    func makeAgentsModel() -> SettingsAgentsViewModel {
        SettingsAgentsViewModel(services: services, mcpEndpoint: mcpEndpoint)
    }

    func makeAppearanceModel() -> SettingsAppearanceViewModel {
        SettingsAppearanceViewModel(services: services, theme: theme)
    }
}
