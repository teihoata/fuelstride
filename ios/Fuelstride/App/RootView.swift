import Combine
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

    private var sessionEndings: some Publisher<Notification, Never> {
        NotificationCenter.default.publisher(for: AppServices.sessionEnded).receive(on: DispatchQueue.main)
    }

    @ViewBuilder
    private var appRoot: some View {
        if environment.hasCompletedOnboarding {
            MainTabView()
                .onReceive(sessionEndings) { _ in
                    environment.sessionEnded()
                }
        } else {
            OnboardingRootView()
        }
    }
}
