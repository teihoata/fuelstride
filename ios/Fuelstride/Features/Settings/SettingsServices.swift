import AuthenticationServices
import Foundation
import FuelstrideKit
import UIKit

/// Every endpoint the Settings screens use.
protocol SettingsService: AiKeyServicing, Sendable {
    func getMe() async -> APIResult<MeResponse>
    func updateMe(_ body: UpdateMeBody) async -> APIResult<MeResponse>
    func getConsent() async -> APIResult<Consent>
    func updateConsent(_ body: UpdateConsentBody) async -> APIResult<Consent>
    func exportAccount() async -> APIResult<AccountExportResponse>
    func deleteAccount() async -> APIResult<EmptyResponse>

    func listConnections(query: PaginationQuery) async -> APIResult<ConnectionListResponse>
    func startConnection(provider: SourceId) async -> APIResult<ConnectionStartResponse>
    func connectionCallback(
        provider: SourceId,
        code: String?,
        state: String,
        error: String?
    ) async -> APIResult<Connection>
    func deleteConnection(provider: SourceId) async -> APIResult<EmptyResponse>
    func importFile(_ body: ImportFileBody) async -> APIResult<JobAcceptedResponse>

    func listAccessTokens(query: PaginationQuery) async -> APIResult<AccessTokenListResponse>
    func createAccessToken(_ body: AccessTokenCreateBody) async -> APIResult<AccessTokenCreateResponse>
    func deleteAccessToken(id: String) async -> APIResult<EmptyResponse>

    func loadSession() async -> AuthTokens?
    func logout(refreshToken: String) async -> APIResult<OkResponse>
    func clearSession() async
}

extension APIClient: SettingsService {}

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
        _ = try? await source.requestAuthorization()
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

/// Opens a provider's sign-in page in ASWebAuthenticationSession and returns the callback URL.
@MainActor
protocol SettingsWebAuthenticating {
    func authenticate(url: URL, callbackScheme: String) async -> URL?
}

/// The system browser session for provider OAuth, returning the `fuelstride://connections/callback` URL.
@MainActor
final class SettingsWebAuthenticator: NSObject, SettingsWebAuthenticating,
    ASWebAuthenticationPresentationContextProviding {
    private var session: ASWebAuthenticationSession?

    func authenticate(url: URL, callbackScheme: String) async -> URL? {
        session?.cancel()
        return await withCheckedContinuation { continuation in
            let session = ASWebAuthenticationSession(
                url: url,
                callbackURLScheme: callbackScheme
            ) { [weak self] callbackURL, _ in
                Task { @MainActor in
                    self?.session = nil
                    continuation.resume(returning: callbackURL)
                }
            }
            session.presentationContextProvider = self
            self.session = session
            if !session.start() {
                self.session = nil
                continuation.resume(returning: nil)
            }
        }
    }

    nonisolated func presentationAnchor(for session: ASWebAuthenticationSession) -> ASPresentationAnchor {
        MainActor.assumeIsolated {
            Self.activeWindow()
        }
    }

    @MainActor
    private static func activeWindow() -> ASPresentationAnchor {
        let scenes = UIApplication.shared.connectedScenes.compactMap { $0 as? UIWindowScene }
        let windows = scenes.flatMap(\.windows)
        if let key = windows.first(where: \.isKeyWindow) {
            return key
        }
        if let first = windows.first {
            return first
        }
        return ASPresentationAnchor(frame: .zero)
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
