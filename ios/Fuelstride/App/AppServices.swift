import Foundation
import FuelstrideKit

/// Builds the dependencies the live app shares. Debug builds running under the
/// UI tests get deterministic doubles that talk to a stubbed API.
@MainActor
enum AppServices {
    static func tokenStore() -> any TokenStore {
        #if DEBUG
        if UITestSupport.isActive {
            return UITestSupport.tokenStore
        }
        #endif
        return KeychainTokenStore()
    }

    static func apiClient(baseURL: URL) -> APIClient {
        #if DEBUG
        if UITestSupport.isActive {
            return APIClient(
                baseURL: baseURL,
                transport: UITestSupport.transport,
                tokenStore: UITestSupport.tokenStore
            )
        }
        #endif
        // One client per server, so the whole app refreshes a session once between them.
        if let client = liveClients[baseURL] {
            return client
        }
        let client = APIClient(
            baseURL: baseURL,
            tokenStore: KeychainTokenStore(),
            hasConnection: { DeviceNetwork.shared.hasConnection },
            onFailure: { DeviceNetwork.shared.log($0) },
            onSessionEnded: {
                NotificationCenter.default.post(name: AppServices.sessionEnded, object: nil)
            }
        )
        liveClients[baseURL] = client
        return client
    }

    /// Posted when the server no longer accepts the stored session, or there is none.
    /// The training plan was stopped, so screens holding it must load again.
    nonisolated static let planStopped = Notification.Name("nz.fuelstride.planStopped")

    /// A health sync has put new data on the server, so Today reads its training again.
    nonisolated static let healthUploaded = Notification.Name("nz.fuelstride.healthUploaded")

    nonisolated static let sessionEnded = Notification.Name("nz.fuelstride.sessionEnded")

    private static var liveClients: [URL: APIClient] = [:]

    static func healthSource() -> any HealthSource {
        #if DEBUG
        if UITestSupport.isActive {
            return UITestHealthSource()
        }
        #endif
        return HealthKitSource()
    }

    static func settingsHealthService() -> any SettingsHealthService {
        #if DEBUG
        if UITestSupport.isActive {
            return UITestSettingsHealthService()
        }
        #endif
        return SettingsLiveHealthService()
    }

    /// The browser sheet Google sign-in opens. UI tests get one that answers at once.
    @MainActor
    static func webAuthenticator() -> any WebAuthenticating {
        #if DEBUG
        if UITestSupport.isActive {
            return UITestWebAuthenticator()
        }
        #endif
        return WebAuthenticator()
    }
}
