import SwiftUI

/// Chooses between the onboarding entry point, the main tab shell and the design gallery.
struct RootView: View {
    @Environment(AppEnvironment.self) private var environment

    var body: some View {
        #if DEBUG
        if UITestSupport.isActive, UITestSupport.showsGallery {
            GalleryView()
        } else {
            appRoot
        }
        #else
        appRoot
        #endif
    }

    @ViewBuilder
    private var appRoot: some View {
        if environment.hasCompletedOnboarding {
            MainTabView()
        } else {
            OnboardingRootView()
        }
    }
}
