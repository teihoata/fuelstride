import FuelstrideDesign
import FuelstrideKit
import SwiftUI

/// The onboarding entry point. It builds the live flow and shows it until onboarding finishes.
struct OnboardingRootView: View {
    @Environment(AppEnvironment.self) private var environment
    @State private var model: OnboardingFlowModel?
    @Environment(\.scheme) private var scheme

    var body: some View {
        Group {
            if let model {
                OnboardingFlowView(model: model)
            } else {
                Screen(scrolls: false) {
                    Spacer(minLength: 0)
                    HStack {
                        Spacer(minLength: 0)
                        ProgressView()
                            .tint(scheme.color(.primary))
                            .accessibilityLabel("Loading onboarding")
                        Spacer(minLength: 0)
                    }
                    Spacer(minLength: 0)
                }
            }
        }
        .task {
            guard model == nil else { return }
            let flow = OnboardingLiveDependencies.makeFlowModel(environment: environment)
            model = flow
            await flow.start()
        }
    }
}
