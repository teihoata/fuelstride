import FuelstrideDesign
import FuelstrideKit
import SwiftUI

/// The optional onboarding step after AI consent: add a Gemini or Claude key, or skip it.
struct AIKeyStepView: View {
    @Bindable var model: AiKeySettingsViewModel
    let canGoBack: Bool
    let onBack: () -> Void
    let onContinue: () -> Void
    let onSkip: () -> Void

    var body: some View {
        OnboardingStepScaffold(
            step: .aiKey,
            title: "Your AI key",
            subtitle: "Add your own Gemini or Claude key, or skip this and add one later in Settings.",
            canGoBack: canGoBack,
            onBack: onBack
        ) {
            switch model.loadState {
            case .loading:
                OnboardingLoadingRow(message: "Loading your AI settings")
            case .error(let failure):
                Banner(
                    "Couldn't load your AI settings",
                    message: failure.message,
                    kind: .error,
                    actionTitle: "Try again"
                ) {
                    Task { await model.load() }
                }
            case .loaded:
                AiKeyContentView(model: model)
            }
            EnergyFilledButton(title: "Continue", energy: .dusk) {
                onContinue()
            }
            .disabled(!model.isAIUsable || model.isSaving || model.isRemoving)
            Button("Skip for now", variant: .outlined, fillsWidth: true) {
                onSkip()
            }
            .disabled(model.isSaving || model.isRemoving)
        }
        .energy(.dusk)
        .task { await model.loadIfNeeded() }
    }
}
