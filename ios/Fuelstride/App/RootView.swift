import SwiftUI

/// Chooses between the onboarding entry point and the main tab shell.
struct RootView: View {
    @Environment(AppEnvironment.self) private var environment

    var body: some View {
        if environment.hasCompletedOnboarding {
            MainTabView()
        } else {
            OnboardingRootView()
        }
    }
}
