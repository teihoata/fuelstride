import FuelstrideDesign
import FuelstrideKit
import SwiftUI

/// AI consent: what is sent, to whom, a toggle per source and a clear Not now.
struct AIConsentStepView: View {
    @Bindable var model: AIConsentViewModel
    let canGoBack: Bool
    let onBack: () -> Void
    let onCompleted: () -> Void
    let onSignInAgain: () -> Void

    var body: some View {
        OnboardingStepScaffold(
            step: .aiConsent,
            title: "AI features",
            subtitle: "Turn on AI only for the sources you choose. You can change this later in Settings.",
            canGoBack: canGoBack,
            onBack: onBack
        ) {
            Card {
                VStack(alignment: .leading, spacing: GeneratedTokens.Spacing.sm) {
                    Text("What is sent, and to whom", role: .titleMedium)
                    Text(
                        "If you turn AI on, Fuelstride sends the data from the sources you select to "
                            + "Anthropic's Claude API or Google's Gemini API to write training plans, "
                            + "meal plans and coach replies. It sends only what each request needs. "
                            + "With your own key, data goes to that provider under your account and "
                            + "its terms; a free Gemini key may let Google use prompts to improve its "
                            + "products.",
                        role: .bodyMedium,
                        colorRole: .onSurfaceVariant
                    )
                }
            }
            if model.withheldSources.contains(.strava) {
                Banner(
                    "Strava stays private",
                    message: "Strava data is shown to you only, never sent to AI, and kept 7 days.",
                    kind: .info
                )
            }
            Card {
                VStack(alignment: .leading, spacing: GeneratedTokens.Spacing.md) {
                    Text("Sources you allow", role: .titleMedium)
                    if model.sources.isEmpty {
                        Text("No sources to choose yet.", role: .bodyMedium, colorRole: .onSurfaceVariant)
                    } else {
                        ForEach(model.sources, id: \.self) { source in
                            sourceToggle(source)
                            if source != model.sources.last {
                                Divider()
                            }
                        }
                    }
                }
            }
            if let message = model.validationMessage {
                OnboardingFieldError(message: message)
            }
            OnboardingErrorBanner(
                "Couldn't save your choice",
                error: model.error,
                onSignInAgain: onSignInAgain
            )
            Button("Turn on AI features", variant: .filled, fillsWidth: true) {
                Task { @MainActor in
                    if await model.allowAI() {
                        onCompleted()
                    }
                }
            }
            .disabled(model.isLoading)
            Button("Not now", variant: .outlined, fillsWidth: true) {
                Task { @MainActor in
                    if await model.notNow() {
                        onCompleted()
                    }
                }
            }
            .disabled(model.isLoading)
            if model.isLoading {
                OnboardingLoadingRow(message: "Saving your choice")
            }
            OnboardingFieldNote("Not now keeps AI features off. You can turn them on later in Settings.")
        }
        .task { model.prepare() }
    }

    private func sourceToggle(_ source: SourceId) -> some View {
        VStack(alignment: .leading, spacing: GeneratedTokens.Spacing.xs) {
            Switch(
                OnboardingLabels.sourceName(source),
                isOn: Binding(
                    get: { model.isSelected(source) },
                    set: { model.setSource(source, isOn: $0) }
                ),
                accessibilityLabel: "Use \(OnboardingLabels.sourceName(source)) data with AI"
            )
            OnboardingFieldNote(sourceNote(source))
        }
    }

    // swiftlint:disable cyclomatic_complexity
    private func sourceNote(_ source: SourceId) -> String {
        switch source {
        case .appleHealth:
            "Workouts, heart rate, sleep, steps and body measurements from Apple Health."
        case .oura:
            "Recovery, sleep and heart-rate data from Oura."
        case .whoop:
            "Recovery, strain and sleep data from WHOOP."
        case .polar:
            "Training and recovery data from Polar."
        case .withings:
            "Weight and body composition data from Withings."
        case .garmin:
            "Workouts and activity data from Garmin."
        case .googleHealth:
            "Fitness and health data from Google Health."
        case .fileImport:
            "Workouts from files you imported."
        case .strava:
            "Strava data is never sent to AI."
        case .healthConnect:
            "Health Connect data."
        case .manual:
            "Data you entered by hand."
        }
    }
    // swiftlint:enable cyclomatic_complexity
}
