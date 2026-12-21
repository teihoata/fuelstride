import Foundation
import Observation

/// The dependencies the app shares with every feature.
@MainActor
@Observable
final class AppEnvironment {
    /// The API host configured by the build's xcconfig files.
    let apiBaseURL: URL

    /// Whether the person has finished the onboarding entry point.
    private(set) var hasCompletedOnboarding: Bool

    private let defaults: UserDefaults
    private static let onboardingKey = "hasCompletedOnboarding"

    init(apiBaseURL: URL, defaults: UserDefaults = .standard) {
        self.apiBaseURL = apiBaseURL
        self.defaults = defaults
        hasCompletedOnboarding = defaults.bool(forKey: Self.onboardingKey)
    }

    static func live(bundle: Bundle = .main) -> AppEnvironment {
        AppEnvironment(apiBaseURL: APIConfiguration.baseURL(in: bundle))
    }

    func completeOnboarding() {
        hasCompletedOnboarding = true
        defaults.set(true, forKey: Self.onboardingKey)
    }
}
