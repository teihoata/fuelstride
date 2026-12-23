import FuelstrideDesign
import FuelstrideKit
import SwiftUI

/// What is said wherever allergies are shown: nothing here can promise that a meal is safe.
enum AllergyCopy {
    static let checkLabels = "Always check ingredients and labels. "
        + "Fuelstride can't promise a meal is safe for an allergy."
    static let startingTitle = "These are starting values"
    static let startingMessage = "Nobody has set them yet. Check them, allergies above all."
}

/// The one editor for meal preferences, opened from "Generate the week" and from Settings.
struct MealPreferencesSheet: View {
    @State private var model: MealPreferencesViewModel
    @State private var isConfirmingDiscard = false
    @Environment(\.dynamicTypeSize) private var dynamicTypeSize
    private let onClose: () -> Void
    private let onSaved: (MeResponse) -> Void

    init(
        model: MealPreferencesViewModel,
        onClose: @escaping () -> Void,
        onSaved: @escaping (MeResponse) -> Void
    ) {
        _model = State(initialValue: model)
        self.onClose = onClose
        self.onSaved = onSaved
    }

    var body: some View {
        Sheet("Meal preferences", onClose: close, isCloseHidden: model.isSaving) {
            switch model.loadState {
            case .loading:
                FuelLoadingSection(label: "Loading your preferences")
            case .failed(let failure):
                loadFailure(failure)
            case .editing:
                if let draft = model.draft {
                    form(draft)
                }
            }
        }
        .energy(.fuel)
        .task { await model.loadIfNeeded() }
        .interactiveDismissDisabled(model.hasChanges || model.isSaving)
        .alert("Discard your changes?", isPresented: $isConfirmingDiscard) {
            SwiftUI.Button("Keep editing", role: .cancel) {}
            SwiftUI.Button("Discard", role: .destructive, action: onClose)
        } message: {
            SwiftUI.Text("They have not been saved.")
        }
    }

    private func close() {
        if model.hasChanges {
            isConfirmingDiscard = true
        } else {
            onClose()
        }
    }

    private func loadFailure(_ failure: MealPreferencesFailure) -> some View {
        let isOffline = failure == .offline
        let message = if case .api(let text) = failure {
            text
        } else {
            "Reconnect to change your preferences."
        }
        return ErrorState(
            title: isOffline ? "You're offline" : "Couldn't load your preferences",
            message: message,
            systemImage: .warning
        ) {
            Task { await model.load() }
        }
    }

    @ViewBuilder
    private func form(_ draft: MealPreferences) -> some View {
        if model.isStartingValues {
            Banner(AllergyCopy.startingTitle, message: AllergyCopy.startingMessage, kind: .warning)
        }
        Group {
            allergySection(draft)
            patternSection(draft)
            dislikeSection(draft)
            skillSection(draft)
            amountSection(draft)
        }
        .disabled(model.isSaving)
        if let failure = model.saveFailure {
            Banner("Not saved", message: failure.message, kind: .error)
        }
        Button("Save preferences", variant: .filled, fillsWidth: true) {
            Task {
                if let response = await model.save() {
                    onSaved(response)
                }
            }
        }
        .disabled(model.isSaving)
        if model.isSaving {
            SettingsProgressRow(message: "Saving your preferences")
        }
        Button("Cancel", variant: .outlined, fillsWidth: true, action: close)
            .disabled(model.isSaving)
    }

    private func allergySection(_ draft: MealPreferences) -> some View {
        VStack(alignment: .leading, spacing: GeneratedTokens.Spacing.sm) {
            heading("Allergies")
            Text(
                draft.allergens.isEmpty ? "None chosen. Choose all that apply." : "Choose all that apply.",
                role: .bodyMedium,
                colorRole: .onSurfaceVariant
            )
            choices(Allergen.allCases) { allergen in
                Chip(FuelCopy.allergen(allergen), isSelected: draft.allergens.contains(allergen)) {
                    model.toggle(allergen)
                }
            }
            Text(AllergyCopy.checkLabels, role: .bodySmall, colorRole: .onSurfaceVariant)
        }
    }

    private func patternSection(_ draft: MealPreferences) -> some View {
        VStack(alignment: .leading, spacing: GeneratedTokens.Spacing.sm) {
            heading("Dietary pattern")
            choices(DietaryPattern.allCases) { pattern in
                Chip(FuelCopy.dietaryPattern(pattern), isSelected: draft.pattern == pattern) {
                    model.draft?.pattern = pattern
                }
            }
        }
    }

    private func dislikeSection(_ draft: MealPreferences) -> some View {
        VStack(alignment: .leading, spacing: GeneratedTokens.Spacing.sm) {
            heading("Dislikes")
            if draft.dislikes.isEmpty {
                Text("None added.", role: .bodyMedium, colorRole: .onSurfaceVariant)
            }
            ForEach(draft.dislikes, id: \.self) { food in
                HStack(spacing: GeneratedTokens.Spacing.sm) {
                    Text(food, role: .bodyLarge)
                    Spacer(minLength: GeneratedTokens.Spacing.sm)
                    IconButton(.close, accessibilityLabel: "Remove \(food)") {
                        model.removeDislike(food)
                    }
                }
            }
            TextField(
                "Food to leave out",
                text: Binding(get: { model.newDislike }, set: { model.newDislike = $0 }),
                prompt: "For example, mushrooms"
            )
            .onSubmit { model.addDislike() }
            Button("Add dislike", variant: .tonal) {
                model.addDislike()
            }
            .disabled(model.newDislike.trimmingCharacters(in: .whitespacesAndNewlines).isEmpty)
        }
    }

    private func skillSection(_ draft: MealPreferences) -> some View {
        VStack(alignment: .leading, spacing: GeneratedTokens.Spacing.sm) {
            heading("Cooking skill")
            choices(CookingSkill.allCases) { skill in
                Chip(FuelCopy.cookingSkill(skill), isSelected: draft.cookingSkill == skill) {
                    model.draft?.cookingSkill = skill
                }
            }
        }
    }

    private func amountSection(_ draft: MealPreferences) -> some View {
        VStack(alignment: .leading, spacing: GeneratedTokens.Spacing.sm) {
            heading("Time and people")
            Stepper(
                "Weeknight limit",
                value: Binding(
                    get: { draft.maxWeeknightMinutes },
                    set: { model.draft?.maxWeeknightMinutes = $0 }
                ),
                in: widened(MealPreferencesViewModel.weeknightRange, to: draft.maxWeeknightMinutes),
                step: 5,
                valueText: "\(draft.maxWeeknightMinutes) min",
                spokenValue: "\(draft.maxWeeknightMinutes) minutes"
            )
            Stepper(
                "Household size",
                value: Binding(
                    get: { draft.householdSize },
                    set: { model.draft?.householdSize = $0 }
                ),
                in: widened(MealPreferencesViewModel.householdRange, to: draft.householdSize),
                valueText: draft.householdSize == 1 ? "1 person" : "\(draft.householdSize) people"
            )
        }
    }

    /// A value saved elsewhere outside the usual range is kept, not clipped.
    private func widened(_ range: ClosedRange<Int>, to value: Int) -> ClosedRange<Int> {
        min(range.lowerBound, value)...max(range.upperBound, value)
    }

    private func heading(_ title: String) -> some View {
        Text(title, role: .titleMedium)
            .padding(.top, GeneratedTokens.Spacing.sm)
            .accessibilityAddTraits(.isHeader)
    }

    /// Chips in as many columns as fit: one at the accessibility text sizes.
    private func choices<Option: Hashable, Content: View>(
        _ options: [Option],
        @ViewBuilder content: @escaping (Option) -> Content
    ) -> some View {
        let columns = dynamicTypeSize.isAccessibilitySize
            ? [GridItem(.flexible(), alignment: .leading)]
            : [GridItem(.adaptive(minimum: 132), alignment: .leading)]
        return LazyVGrid(columns: columns, alignment: .leading, spacing: GeneratedTokens.Spacing.sm) {
            ForEach(options, id: \.self, content: content)
        }
    }
}
