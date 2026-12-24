import FuelstrideDesign
import FuelstrideKit
import SwiftUI

/// Goal: kind, title, sport, target date and weekly availability.
struct GoalStepView: View {
    @Bindable var model: GoalViewModel
    let canGoBack: Bool
    let onBack: () -> Void
    let onCompleted: () -> Void
    let onSignInAgain: () -> Void

    var body: some View {
        OnboardingStepScaffold(
            step: .goal,
            subtitle: "This shapes your training plan.",
            canGoBack: canGoBack,
            onBack: onBack
        ) {
            GoalFormFields(model: model)
            OnboardingErrorBanner(
                "Couldn't save your goal",
                error: model.error,
                onSignInAgain: onSignInAgain
            )
            Button("Continue", variant: .filled, fillsWidth: true) {
                Task { @MainActor in
                    if await model.submit() {
                        onCompleted()
                    }
                }
            }
            .disabled(model.isLoading)
            if model.isLoading {
                OnboardingLoadingRow(message: "Saving your goal")
            }
        }
        .task { await model.loadSaved() }
    }
}
