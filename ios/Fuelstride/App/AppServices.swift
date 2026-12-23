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
        return APIClient(
            baseURL: baseURL,
            tokenStore: KeychainTokenStore(),
            hasConnection: { DeviceNetwork.shared.hasConnection },
            onFailure: { DeviceNetwork.shared.log($0) }
        )
    }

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
