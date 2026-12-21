import Foundation
import Testing
@testable import Fuelstride

@Suite struct AppEnvironmentTests {
    @Test @MainActor func onboardingIsRemembered() throws {
        let suite = "AppEnvironmentTests.\(UUID().uuidString)"
        let defaults = try #require(UserDefaults(suiteName: suite))
        defer { defaults.removePersistentDomain(forName: suite) }
        let baseURL = try #require(URL(string: "http://localhost:8787"))

        let environment = AppEnvironment(apiBaseURL: baseURL, defaults: defaults)
        #expect(!environment.hasCompletedOnboarding)

        environment.completeOnboarding()
        #expect(environment.hasCompletedOnboarding)
        #expect(AppEnvironment(apiBaseURL: baseURL, defaults: defaults).hasCompletedOnboarding)
    }
}
