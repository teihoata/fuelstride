import FuelstrideDesign
import FuelstrideKit
import SwiftUI

/// The generate-the-week sheet: preferences, progress, proposal review, accept or reject.
struct FuelGenerateWeekSheet: View {
    @State private var model: FuelGenerateWeekViewModel
    @State private var isShowingAI = false
    @State private var editor: EditorItem?
    private let onClose: () -> Void

    init(
        services: FuelServices,
        onClose: @escaping () -> Void,
        onChanged: FuelChangeHandler? = nil
    ) {
        _model = State(initialValue: FuelGenerateWeekViewModel(
            services: services,
            onChanged: onChanged
        ))
        self.onClose = onClose
    }

    init(model: FuelGenerateWeekViewModel, onClose: @escaping () -> Void = {}) {
        _model = State(initialValue: model)
        self.onClose = onClose
    }

    var body: some View {
        Sheet("Generate the week", onClose: onClose) {
            switch model.state {
            case .loading:
                FuelLoadingSection(label: "Loading your preferences")
            case .preferences(let preferences, _):
                preferencesView(preferences)
            case .generating(let preferences):
                generatingView(preferences)
            case .review(let review):
                reviewView(review)
            case .submitting(let decision, _):
                submittingView(decision)
            case .submissionFailed(let decision, _, let error):
                submissionFailedView(decision: decision, error: error)
            case .accepted(let plan):
                acceptedView(plan)
            case .rejected:
                rejectedView
            case .empty:
                emptyView
            case .error(let error):
                FuelErrorView(
                    error: error,
                    onConnectAI: error == .unavailable ? { isShowingAI = true } : nil
                ) {
                    Task { await model.retry() }
                }
                if case .noWeekFits = error {
                    Button("Edit preferences", variant: .tonal, fillsWidth: true, action: openEditor)
                }
            }
        }
        .energy(.fuel)
        .fuelRefreshNotice(model.refreshFailure) {
            Task { await model.retry() }
        }
        .task { await model.loadIfNeeded() }
        .sheet(isPresented: $isShowingAI) {
            SettingsAiKeySheet()
        }
        .sheet(item: $editor) { item in
            MealPreferencesSheet(
                model: item.model,
                onClose: { editor = nil },
                onSaved: { response in
                    model.applySaved(response)
                    editor = nil
                }
            )
        }
    }

    private func openEditor() {
        editor = EditorItem(model: model.makeEditor())
    }

    private var isStale: Bool {
        if case .preferences(_, true) = model.state {
            return true
        }
        return false
    }

    @ViewBuilder
    private func preferencesView(_ preferences: FuelWeekPreferences) -> some View {
        if let message = model.checkMessage {
            Banner("Check before generating", message: message, kind: .warning)
        }
        if preferences.isStartingValues {
            Banner(AllergyCopy.startingTitle, message: AllergyCopy.startingMessage, kind: .warning)
        }
        SegmentedControl(
            options: MealWeek.allCases,
            selection: Binding(get: { preferences.week }, set: { model.choose($0) }),
            accessibilityLabel: "Week to plan"
        ) { $0.title }
        Ticket(
            eyebrow: "Seven days of meals",
            title: preferences.weekTitle,
            acceptTitle: "Generate the week",
            secondaryTitle: "Edit preferences",
            // A saved copy may be out of date, so it cannot be generated from.
            onAccept: isStale ? nil : { Task { await model.generate() } },
            onSecondary: openEditor,
            outlinesSecondary: true
        ) {
            VStack(alignment: .leading, spacing: GeneratedTokens.Spacing.xs) {
                Text(weekNote(preferences), role: .bodyMedium)
                FuelSummaryRow(label: "Allergies", value: preferences.allergensText)
                FuelSummaryRow(label: "Dietary pattern", value: preferences.patternText)
                FuelSummaryRow(label: "Dislikes", value: preferences.dislikesText)
                FuelSummaryRow(label: "Cooking skill", value: preferences.cookingSkillText)
                FuelSummaryRow(label: "Weeknight limit", value: preferences.weeknightText)
                FuelSummaryRow(label: "Household size", value: preferences.householdText)
                Text(AllergyCopy.checkLabels, role: .bodySmall)
            }
        }
        if isStale {
            Text(
                "These are saved copies. They must be checked before you can generate.",
                role: .bodyMedium,
                colorRole: .onSurfaceVariant
            )
            Button("Try again", variant: .tonal, fillsWidth: true) {
                Task { await model.load() }
            }
        }
    }

    private func weekNote(_ preferences: FuelWeekPreferences) -> String {
        var note = "Meals starting \(FuelCalendar.displayDate(preferences.weekStart)), "
            + "built from these preferences and your training targets."
        if let passed = preferences.passedDaysText {
            note += " " + passed
        }
        if preferences.week == .nextWeek {
            note += " This week's meals stay until then."
        }
        return note
    }

    @ViewBuilder
    private func generatingView(_ preferences: FuelWeekPreferences) -> some View {
        Text(preferences.weekTitle, role: .eyebrow, colorRole: .tertiary)
        Statement("Building your week.")
        Text(
            "Seven days of meals can take up to a minute. Keep this sheet open to review them.",
            role: .bodyLarge,
            colorRole: .onSurfaceVariant
        )
        FuelLoadingSection(label: "Generating your week")
    }

    @ViewBuilder
    private func reviewView(_ review: FuelWeekReview) -> some View {
        Ticket(
            eyebrow: "Proposed week",
            title: review.weekTitle,
            acceptTitle: "Accept week",
            secondaryTitle: "Reject proposal",
            onAccept: { Task { await model.accept() } },
            onSecondary: { Task { await model.reject() } },
            summary: {
                VStack(alignment: .leading, spacing: GeneratedTokens.Spacing.xs) {
                    Text(review.summary, role: .bodyLarge)
                    Text(AllergyCopy.checkLabels, role: .bodySmall)
                }
            }
        )
        ForEach(review.days) { day in
            reviewDay(day)
        }
    }

    @ViewBuilder
    private func reviewDay(_ day: FuelReviewDay) -> some View {
        Text(day.dateText, role: .eyebrow, colorRole: .tertiary)
            .accessibilityAddTraits(.isHeader)
        if day.meals.isEmpty {
            Text("No meals planned.", role: .bodyMedium, colorRole: .onSurfaceVariant)
        } else {
            ForEach(day.meals) { meal in
                FuelCoverCard {
                    FuelCover(recipeId: meal.recipeId ?? meal.id, ingredients: meal.ingredients ?? [])
                } details: {
                    VStack(alignment: .leading, spacing: GeneratedTokens.Spacing.xs) {
                        Text(meal.slotTitle, role: .eyebrow, colorRole: .onSurfaceVariant)
                        Text(meal.recipeTitle, role: .titleLarge)
                        Text(meal.servingsText, role: .bodySmall, colorRole: .onSurfaceVariant)
                    }
                    .accessibilityElement(children: .combine)
                }
            }
        }
    }

    @ViewBuilder
    private func submittingView(_ decision: FuelProposalDecision) -> some View {
        Statement("\(decision.title).")
        Text("This only takes a moment.", role: .bodyLarge, colorRole: .onSurfaceVariant)
        FuelLoadingSection(label: decision.title)
    }

    @ViewBuilder
    private func submissionFailedView(
        decision: FuelProposalDecision,
        error: FuelScreenError
    ) -> some View {
        ErrorState(
            title: submissionErrorTitle(decision, error: error),
            message: error.message,
            systemImage: .warning
        ) {
            Task { await model.retrySubmission() }
        }
        Button("Back to proposal", variant: .outlined, fillsWidth: true) {
            model.returnToReview()
        }
    }

    private func submissionErrorTitle(
        _ decision: FuelProposalDecision,
        error: FuelScreenError
    ) -> String {
        if case .offline = error {
            return error.title
        }
        switch decision {
        case .accept:
            return "Couldn't accept the week"
        case .reject:
            return "Couldn't reject the proposal"
        }
    }

    private func acceptedView(_ plan: MealPlan) -> some View {
        EmptyState(
            title: "Week accepted",
            message: acceptedMessage(plan),
            systemImage: .success,
            actionTitle: "Done",
            action: onClose
        )
    }

    private func acceptedMessage(_ plan: MealPlan) -> String {
        let date = FuelCalendar.displayDate(plan.weekStart)
        return plan.weekStart > FuelCalendar.today()
            ? "Your meals from \(date) are in Fuel. They take over on that day."
            : "The meals starting \(date) are now your plan for this week."
    }

    private var rejectedView: some View {
        EmptyState(
            title: "Proposal rejected",
            message: "Nothing changed in your meal plan.",
            systemImage: .info,
            actionTitle: "Generate another week"
        ) {
            model.startAgain()
        }
    }

    private var emptyView: some View {
        EmptyState(
            title: "No proposal to review",
            message: "The generator finished without returning a meal plan. Try again.",
            systemImage: .info,
            actionTitle: "Try again"
        ) {
            Task { await model.retry() }
        }
    }
}

private struct EditorItem: Identifiable {
    let model: MealPreferencesViewModel
    var id: ObjectIdentifier { ObjectIdentifier(model) }
}
