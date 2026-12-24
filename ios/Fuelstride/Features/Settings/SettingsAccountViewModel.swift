import Foundation
import FuelstrideDesign
import FuelstrideKit
import Observation

/// Drives the Account screen: account details, editing, sign out and deletion.
@MainActor
@Observable
final class SettingsAccountViewModel {
    @ObservationIgnored private let services: any SettingsService
    @ObservationIgnored private let onSignOut: @MainActor () -> Void
    @ObservationIgnored private let mealPreferences: any MealPreferencesServicing
    @ObservationIgnored private let confirmations: any MealPreferencesConfirmations
    @ObservationIgnored private var hasLoaded: Bool
    @ObservationIgnored private var loadedResponse: MeResponse?
    @ObservationIgnored private let savedAccount: (@Sendable () async -> MeResponse?)?

    private(set) var state: SettingsScreenState<SettingsAccountContent>
    private(set) var isSigningOut = false
    private(set) var isShowingDeleteConfirmation = false
    private(set) var isDeleting = false
    private(set) var deleteError: SettingsError?

    init(
        services: any SettingsService,
        onSignOut: @escaping @MainActor () -> Void = {},
        initialState: SettingsScreenState<SettingsAccountContent>? = nil,
        mealPreferences: (any MealPreferencesServicing)? = nil,
        confirmations: any MealPreferencesConfirmations = DefaultsMealPreferencesConfirmations(),
        savedAccount: (@Sendable () async -> MeResponse?)? = nil
    ) {
        self.savedAccount = savedAccount
        self.mealPreferences = mealPreferences ?? SettingsMealPreferencesService(services: services)
        self.confirmations = confirmations
        self.services = services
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
            loadedResponse = response
            state = .content(
                SettingsAccountContent(user: response.user, profile: response.profile),
                isStale: false
            )
        case .failure(let error):
            state = .error(.api(error.code))
        case .offline:
            // The saved copy stands, so that the saved goal can still be seen.
            if let response = await savedAccount?() {
                state = .content(
                    SettingsAccountContent(user: response.user, profile: response.profile),
                    isStale: true
                )
            } else {
                state = .error(.offline)
            }
        }
    }

    /// An editor prefilled from the loaded account, or nil before content loads.
    func makeProfileEditor() -> SettingsProfileEditorViewModel? {
        guard let loadedResponse else { return nil }
        return SettingsProfileEditorViewModel(response: loadedResponse, services: services)
    }

    /// The meal preferences editor, the same one "Generate the week" opens.
    func makeMealPreferencesEditor() -> MealPreferencesViewModel {
        MealPreferencesViewModel(services: mealPreferences, confirmations: confirmations)
    }

    /// Applies a saved profile response to the screen.
    func applySavedProfile(_ response: MeResponse) {
        loadedResponse = response
        state = .content(
            SettingsAccountContent(user: response.user, profile: response.profile),
            isStale: false
        )
    }

    /// Signs out locally and on the server, then hands control back to the app root.
    func signOut() async {
        guard !isSigningOut else { return }
        isSigningOut = true
        defer { isSigningOut = false }
        if let session = await services.loadSession() {
            _ = await services.logout(refreshToken: session.refreshToken)
        }
        await services.clearSession()
        onSignOut()
    }

    func requestDeleteAccount() {
        guard !isDeleting else { return }
        deleteError = nil
        isShowingDeleteConfirmation = true
    }

    func cancelDeleteAccount() {
        isShowingDeleteConfirmation = false
    }

    /// Permanently deletes the account after confirmation. Returns true on success.
    @discardableResult
    func confirmDeleteAccount() async -> Bool {
        guard !isDeleting else { return false }
        isShowingDeleteConfirmation = false
        isDeleting = true
        deleteError = nil
        defer { isDeleting = false }
        let result = await services.deleteAccount()
        switch result {
        case .success:
            await services.clearSession()
            onSignOut()
            return true
        case .failure(let error):
            deleteError = .api(error.code)
            return false
        case .offline:
            deleteError = .offline
            return false
        }
    }
}
