import Foundation
import FuelstrideKit

/// Every endpoint the Settings screens use.
protocol SettingsService: AiKeyServicing, ConnectionKeyServicing, Sendable {
    func getMe() async -> APIResult<MeResponse>
    func updateMe(_ body: UpdateMeBody) async -> APIResult<MeResponse>
    func getConsent() async -> APIResult<Consent>
    func updateConsent(_ body: UpdateConsentBody) async -> APIResult<Consent>
    func exportAccount() async -> APIResult<AccountExportResponse>
    func deleteAccount() async -> APIResult<EmptyResponse>

    func startConnection(provider: SourceId) async -> APIResult<ConnectionStartResponse>
    func importFile(_ body: ImportFileBody) async -> APIResult<JobAcceptedResponse>

    func listAccessTokens(query: PaginationQuery) async -> APIResult<AccessTokenListResponse>
    func createAccessToken(_ body: AccessTokenCreateBody) async -> APIResult<AccessTokenCreateResponse>
    func deleteAccessToken(id: String) async -> APIResult<EmptyResponse>

    func loadSession() async -> AuthTokens?
    func logout(refreshToken: String) async -> APIResult<OkResponse>
    func clearSession() async
}

extension APIClient: SettingsService {}

/// The meal preferences editor over the Settings endpoints.
struct SettingsMealPreferencesService: MealPreferencesServicing {
    let services: any SettingsService

    func freshMe() async -> APIResult<MeResponse> { await services.getMe() }

    func updateMe(_ body: UpdateMeBody) async -> APIResult<MeResponse> { await services.updateMe(body) }
}

/// Apple Health access and sync for the Connections screen.
protocol SettingsHealthService: Sendable {
    func status() async -> SettingsHealthInfo
    func requestAuthorization() async -> HealthAuthorizationState
    func syncNow() async -> SettingsHealthSyncResult
}

/// The live Apple Health service backed by HealthKit and the background sync service.
struct SettingsLiveHealthService: SettingsHealthService {
    private let source: HealthKitSyncSource
    private let lastSync: @Sendable () async -> Date?

    init(
        source: HealthKitSyncSource = HealthKitSyncSource(),
        lastSync: @escaping @Sendable () async -> Date? = {
            await MainActor.run { HealthSyncService.lastSyncDate }
        }
    ) {
        self.source = source
        self.lastSync = lastSync
    }

    func status() async -> SettingsHealthInfo {
        let authorization = await source.authorizationState()
        let lastSyncAt = await lastSync()
        return SettingsHealthInfo(authorization: authorization, lastSyncAt: lastSyncAt)
    }

    func requestAuthorization() async -> HealthAuthorizationState {
        do {
            try await source.requestReadAuthorization()
        } catch HealthSourceError.notAllowedForApp {
            return .notAllowedForApp
        } catch {
            // Any other failure leaves the state as it was, so the person can try again.
        }
        return await source.authorizationState()
    }

    func syncNow() async -> SettingsHealthSyncResult {
        let authorization = await source.authorizationState()
        guard authorization == .authorized else {
            return .failure(.message("Allow Apple Health access first."))
        }
        let before = await lastSync()
        switch await HealthSyncService.syncNow() {
        case .completed:
            let after = await lastSync()
            return .success(after ?? before)
        case .alreadySyncing:
            return .inProgress
        case .skipped, .failed:
            return .failure(.message("Couldn't sync Apple Health right now. Check your connection and try again."))
        }
    }
}

/// Builds the live Settings dependencies from the app environment.
@MainActor
enum SettingsLiveServices {
    static func makeService(baseURL: URL) -> any SettingsService {
        AppServices.apiClient(baseURL: baseURL)
    }

    static func makeHealthService() -> any SettingsHealthService {
        AppServices.settingsHealthService()
    }
}
