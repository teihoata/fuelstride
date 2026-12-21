import FuelstrideDesign
import SwiftUI

/// The onboarding entry point. Later tasks add sign-in, goal and consent steps.
struct OnboardingRootView: View {
    @Environment(AppEnvironment.self) private var environment

    var body: some View {
        VStack(spacing: Spacing.points(6)) {
            Spacer()
            Image(systemName: "figure.run.circle.fill")
                .font(.system(size: 72))
                .foregroundStyle(.tint)
                .accessibilityHidden(true)
            VStack(spacing: Spacing.points(2)) {
                Text("Welcome to Fuelstride")
                    .font(.largeTitle.bold())
                    .multilineTextAlignment(.center)
                Text("Training, food and groceries that fit your goal.")
                    .font(.body)
                    .foregroundStyle(.secondary)
                    .multilineTextAlignment(.center)
            }
            Spacer()
            Button("Get started") {
                environment.completeOnboarding()
            }
            .buttonStyle(.borderedProminent)
            .controlSize(.large)
            .frame(maxWidth: .infinity)
        }
        .padding(Spacing.points(4))
    }
}
