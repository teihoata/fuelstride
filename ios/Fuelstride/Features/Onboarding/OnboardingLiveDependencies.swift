import Foundation
import FuelstrideKit

/// Builds the live onboarding flow from the app's shared environment.
@MainActor
enum OnboardingLiveDependencies {
    static func makeFlowModel(environment: AppEnvironment) -> OnboardingFlowModel {
        let api = AppServices.apiClient(baseURL: environment.apiBaseURL)
        let services = OnboardingServices(api: api)
        let syncRunner = OnboardingSetupCheckRunner(account: api, connections: api)
        return OnboardingFlowModel(
            services: services,
            healthSource: AppServices.healthSource(),
            syncRunner: syncRunner,
            store: UserDefaultsOnboardingProgressStore(),
            onFinish: environment.completeOnboarding
        )
    }
}
