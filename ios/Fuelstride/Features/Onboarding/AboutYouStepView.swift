import FuelstrideDesign
import FuelstrideKit
import SwiftUI

/// About you: optional birth year, sex, height and weight with why each helps.
struct AboutYouStepView: View {
    @Bindable var model: AboutYouViewModel
    let canGoBack: Bool
    let onBack: () -> Void
    let onCompleted: () -> Void
    let onSignInAgain: () -> Void

    private var sexOptions: [Sex?] {
        [nil] + Sex.allCases.map { Optional($0) }
    }

    var body: some View {
        OnboardingStepScaffold(
            step: .aboutYou,
            subtitle: "All of these are optional. They help estimate energy and training load, "
                + "and you can change them later in Settings.",
            canGoBack: canGoBack,
            onBack: onBack
        ) {
            VStack(alignment: .leading, spacing: GeneratedTokens.Spacing.sm) {
                TextField("Birth year", text: $model.birthYear, prompt: "1990", systemImage: .calendar)
                    .keyboardType(.numberPad)
                OnboardingFieldNote("Helps estimate heart-rate zones and recovery needs.")
                if let message = model.birthYearError {
                    OnboardingFieldError(message: message)
                }
            }
            VStack(alignment: .leading, spacing: GeneratedTokens.Spacing.sm) {
                Picker("Sex (optional)", selection: $model.sex, options: sexOptions) { sex in
                    sex.map(OnboardingLabels.sex) ?? "Not set"
                }
                OnboardingFieldNote("Used with your height and weight to estimate energy needs.")
            }
            VStack(alignment: .leading, spacing: GeneratedTokens.Spacing.sm) {
                TextField("Height", text: $model.heightCm, prompt: "175 cm", systemImage: .distance)
                    .keyboardType(.decimalPad)
                OnboardingFieldNote("Helps estimate stride, workload and energy needs.")
                if let message = model.heightError {
                    OnboardingFieldError(message: message)
                }
            }
            VStack(alignment: .leading, spacing: GeneratedTokens.Spacing.sm) {
                TextField("Weight", text: $model.weightKg, prompt: "70 kg", systemImage: .recovery)
                    .keyboardType(.decimalPad)
                OnboardingFieldNote("Used for energy estimates and training load.")
                if let message = model.weightError {
                    OnboardingFieldError(message: message)
                }
            }
            OnboardingErrorBanner(
                "Couldn't save your details",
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
                OnboardingLoadingRow(message: "Saving your details")
            }
            Button("Skip for now", variant: .outlined, fillsWidth: true) {
                if model.skip() {
                    onCompleted()
                }
            }
            .disabled(model.isLoading)
        }
        .task { await model.loadSaved() }
    }
}
