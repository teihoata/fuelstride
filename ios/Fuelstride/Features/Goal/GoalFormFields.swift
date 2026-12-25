import FuelstrideDesign
import FuelstrideKit
import SwiftUI

/// The goal's fields, the same in onboarding and afterwards.
struct GoalFormFields: View {
    @Bindable var model: GoalViewModel

    @Environment(\.dynamicTypeSize) private var dynamicTypeSize

    private var sportOptions: [Sport?] {
        [nil] + Sport.allCases.map { Optional($0) }
    }

    var body: some View {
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
            if let note = model.availabilityNote {
                OnboardingFieldNote(note)
            }
        }
        if let weight = model.targetWeightText {
            VStack(alignment: .leading, spacing: GeneratedTokens.Spacing.sm) {
                Switch("Keep target weight of \(weight)", isOn: $model.keepsTargetValue)
                OnboardingFieldNote("Your energy targets move towards it at a safe pace.")
            }
        }
    }
}
