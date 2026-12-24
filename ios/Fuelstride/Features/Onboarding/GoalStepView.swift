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

    @Environment(\.dynamicTypeSize) private var dynamicTypeSize

    private var sportOptions: [Sport?] {
        [nil] + Sport.allCases.map { Optional($0) }
    }

    var body: some View {
        OnboardingStepScaffold(
            step: .goal,
            subtitle: "This shapes your training plan.",
            canGoBack: canGoBack,
            onBack: onBack
        ) {
            VStack(alignment: .leading, spacing: GeneratedTokens.Spacing.sm) {
                Text("Goal type", role: .titleMedium)
                LazyVGrid(
                    columns: [
                        GridItem(
                            .adaptive(minimum: dynamicTypeSize.isAccessibilitySize ? 260 : 132),
                            spacing: GeneratedTokens.Spacing.sm
                        )
                    ],
                    alignment: .leading,
                    spacing: GeneratedTokens.Spacing.sm
                ) {
                    ForEach(GoalKind.allCases, id: \.self) { kind in
                        Chip(OnboardingLabels.goalKind(kind), isSelected: model.kind == kind) {
                            model.kind = kind
                        }
                    }
                }
                .fuelstrideSensoryFeedback(.selection, trigger: model.kind)
            }
            VStack(alignment: .leading, spacing: GeneratedTokens.Spacing.sm) {
                TextField(
                    "Goal title",
                    text: $model.title,
                    prompt: "Auckland Half Marathon",
                    systemImage: .star
                )
                if let message = model.titleError {
                    OnboardingFieldError(message: message)
                }
            }
            Picker("Sport (optional)", selection: $model.sport, options: sportOptions) { sport in
                sport.map(OnboardingLabels.sport) ?? "No sport"
            }
            VStack(alignment: .leading, spacing: GeneratedTokens.Spacing.sm) {
                Switch("I have a target date", isOn: $model.usesTargetDate)
                if model.usesTargetDate {
                    DatePicker("Target date", selection: $model.targetDate)
                    if let message = model.targetDateError {
                        OnboardingFieldError(message: message)
                    }
                }
            }
            VStack(alignment: .leading, spacing: GeneratedTokens.Spacing.sm) {
                ScallopPicker("Days per week", value: $model.daysPerWeek, in: 1...7)
                if let message = model.daysError {
                    OnboardingFieldError(message: message)
                }
            }
            VStack(alignment: .leading, spacing: GeneratedTokens.Spacing.sm) {
                TextField(
                    "Minutes per day",
                    text: $model.minutesPerDay,
                    prompt: "45",
                    systemImage: .time
                )
                .keyboardType(.numberPad)
                OnboardingFieldNote("How long you can train on each training day.")
                if let message = model.minutesError {
                    OnboardingFieldError(message: message)
                }
            }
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
