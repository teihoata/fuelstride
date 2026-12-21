import FuelstrideDesign
import FuelstrideKit
import SwiftUI

/// The generate-the-week sheet: preferences, progress, proposal review, accept or reject.
struct FuelGenerateWeekSheet: View {
    @State private var model: FuelGenerateWeekViewModel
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
            case .preferences(let preferences, let isStale):
                preferencesView(preferences, isStale: isStale)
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
                FuelErrorView(error: error) {
                    Task { await model.retry() }
                }
            }
        }
        .task { await model.loadIfNeeded() }
    }

    @ViewBuilder
    private func preferencesView(_ preferences: FuelWeekPreferences, isStale: Bool) -> some View {
        if isStale {
            FuelStaleBanner()
        }
        Text(preferences.weekTitle, role: .titleLarge)
            .accessibilityAddTraits(.isHeader)
        Text(
            "Fuelstride builds seven days of meals starting "
                + "\(FuelCalendar.displayDate(preferences.weekStart)) "
                + "from these preferences and your training targets.",
            role: .bodyMedium,
            colorRole: .onSurfaceVariant
        )
        ListGroup {
            FuelSummaryRow(label: "Dietary pattern", value: preferences.patternText)
            FuelSummaryRow(label: "Allergens", value: preferences.allergensText)
            FuelSummaryRow(label: "Dislikes", value: preferences.dislikesText)
            FuelSummaryRow(label: "Cooking skill", value: preferences.cookingSkillText)
            FuelSummaryRow(label: "Weeknight limit", value: preferences.weeknightText)
            FuelSummaryRow(label: "Household size", value: preferences.householdText, showsDivider: false)
        }
        Button("Generate the week", variant: .filled, fillsWidth: true) {
            Task { await model.generate() }
        }
    }

    @ViewBuilder
    private func generatingView(_ preferences: FuelWeekPreferences) -> some View {
        Text(preferences.weekTitle, role: .titleLarge)
            .accessibilityAddTraits(.isHeader)
        FuelLoadingSection(label: "Generating your week")
        Text(
            "Fuelstride is building seven days of meals. This can take up to a minute. "
                + "Keep this sheet open to review the proposed week.",
            role: .bodyMedium,
            colorRole: .onSurfaceVariant
        )
    }

    @ViewBuilder
    private func reviewView(_ review: FuelWeekReview) -> some View {
        Text(review.weekTitle, role: .titleLarge)
            .accessibilityAddTraits(.isHeader)
        Card {
            VStack(alignment: .leading, spacing: GeneratedTokens.Spacing.xs) {
                Text("Proposed week", role: .labelLarge, colorRole: .onSurfaceVariant)
                Text(review.summary, role: .bodyMedium)
            }
        }
        ForEach(review.days) { day in
            reviewDay(day)
        }
        Button("Accept week", variant: .filled, fillsWidth: true) {
            Task { await model.accept() }
        }
        Button("Reject proposal", variant: .outlined, fillsWidth: true) {
            Task { await model.reject() }
        }
    }

    private func reviewDay(_ day: FuelReviewDay) -> some View {
        Card {
            VStack(alignment: .leading, spacing: GeneratedTokens.Spacing.sm) {
                Text(day.dateText, role: .titleMedium)
                if day.meals.isEmpty {
                    Text("No meals planned.", role: .bodySmall, colorRole: .onSurfaceVariant)
                } else {
                    ForEach(day.meals) { meal in
                        VStack(alignment: .leading, spacing: 2) {
                            Text(meal.slotTitle, role: .labelLarge, colorRole: .onSurfaceVariant)
                            Text(meal.recipeTitle, role: .bodyLarge)
                            Text(meal.servingsText, role: .bodySmall, colorRole: .onSurfaceVariant)
                        }
                        .accessibilityElement(children: .combine)
                    }
                }
            }
        }
    }

    @ViewBuilder
    private func submittingView(_ decision: FuelProposalDecision) -> some View {
        FuelLoadingSection(label: decision.title)
        Text("This only takes a moment.", role: .bodyMedium, colorRole: .onSurfaceVariant)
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

    @ViewBuilder
    private func acceptedView(_ plan: MealPlan) -> some View {
        Banner(
            "Week accepted",
            message: "The meals starting \(FuelCalendar.displayDate(plan.weekStart)) are now your active plan.",
            kind: .success
        )
        Button("Done", variant: .filled, fillsWidth: true, action: onClose)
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
