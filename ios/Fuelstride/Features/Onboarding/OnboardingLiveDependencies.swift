import Foundation
import FuelstrideKit

/// Builds the live onboarding flow from the app's shared environment.
@MainActor
enum OnboardingLiveDependencies {
    static func makeFlowModel(environment: AppEnvironment) -> OnboardingFlowModel {
        let tokenStore = KeychainTokenStore()
        let api = APIClient(baseURL: environment.apiBaseURL, tokenStore: tokenStore)
        let services = OnboardingServices(api: api)
        let syncRunner = OnboardingSetupCheckRunner(account: api, connections: api)
        return OnboardingFlowModel(
            services: services,
            healthSource: HealthKitSource(),
            syncRunner: syncRunner,
            store: UserDefaultsOnboardingProgressStore(),
            onFinish: environment.completeOnboarding
        )
    }
}
