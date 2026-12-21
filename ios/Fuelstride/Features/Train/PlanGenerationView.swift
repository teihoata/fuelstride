import FuelstrideDesign
import FuelstrideKit
import SwiftUI

/// Builds the live plan generation view model from Train's service.
struct LivePlanGenerationView: View {
    @State private var model: PlanGenerationViewModel
    let onClose: () -> Void

    init(
        trainModel: TrainViewModel?,
        initialProposal: Proposal?,
        onClose: @escaping () -> Void
    ) {
        self.onClose = onClose
        if let service = trainModel?.service {
            _model = State(initialValue: PlanGenerationViewModel(
                service: service,
                initialProposal: initialProposal
            ))
        } else {
            _model = State(initialValue: PlanGenerationViewModel(previewState: .empty))
        }
    }

    var body: some View {
        PlanGenerationScreen(model: model, onClose: onClose)
    }
}

/// The plan generation flow: goal summary, job progress, proposal review and accept or reject.
struct PlanGenerationScreen: View {
    let model: PlanGenerationViewModel
    let onClose: () -> Void

    var body: some View {
        Sheet("Generate a plan", onClose: onClose) {
            switch model.state {
            case .loading:
                loadingView
            case .empty:
                EmptyState(
                    title: "No active goal",
                    message: "Add a goal before generating a training plan.",
                    systemImage: .plan
                )
            case .error(let error):
                ErrorState(
                    title: errorTitle(error),
                    message: errorMessage(error),
                    systemImage: .warning,
                    retryTitle: "Try again"
                ) {
                    Task { await model.reload() }
                }
            case .goal(let goal):
                goalView(goal)
            case .generating(let message):
                generatingView(message)
            case .review(let review):
                reviewView(review)
            case .accepted(let message):
                decisionView(title: "Plan accepted", message: message, symbol: .success)
            case .rejected(let message):
                decisionView(title: "Proposal rejected", message: message, symbol: .info)
            }
        }
        .task {
            await model.loadIfNeeded()
        }
    }

    private var loadingView: some View {
        VStack(alignment: .leading, spacing: GeneratedTokens.Spacing.md) {
            Text("Loading your goal…", role: .titleMedium)
            Skeleton(width: 220, height: 24, shape: .sm, label: "Loading goal")
            Skeleton(height: 80, shape: .md, label: "Loading goal details")
        }
    }

    private func goalView(_ goal: TrainGoalSummary) -> some View {
        VStack(alignment: .leading, spacing: GeneratedTokens.Spacing.md) {
            Card {
                VStack(alignment: .leading, spacing: GeneratedTokens.Spacing.sm) {
                    Text("Your goal", role: .titleMedium)
                    Text(goal.title, role: .titleLarge)
                        .accessibilityAddTraits(.isHeader)
                    Text(goal.kindLabel, role: .labelLarge, colorRole: .primary)
                    if let sport = goal.sportLabel {
                        Text("Sport: \(sport)", role: .bodyMedium)
                    }
                    if let target = goal.targetDateText {
                        Text("Target date: \(target)", role: .bodyMedium, monospacedDigits: true)
                    }
                    Text(goal.availabilityText, role: .bodyMedium)
                    if !goal.constraints.isEmpty {
                        Divider()
                        Text("Constraints", role: .titleSmall)
                        ForEach(goal.constraints, id: \.self) { constraint in
                            Text("• \(constraint)", role: .bodyMedium, colorRole: .onSurfaceVariant)
                        }
                    }
                }
            }
            Text(
                "Fuelstride builds the plan from this goal, your recent training and recovery.",
                role: .bodySmall,
                colorRole: .onSurfaceVariant
            )
            Button("Generate plan", variant: .filled, fillsWidth: true) {
                Task { await model.generate() }
            }
        }
    }

    private func generatingView(_ message: String) -> some View {
        Card {
            VStack(alignment: .leading, spacing: GeneratedTokens.Spacing.md) {
                ProgressView()
                    .accessibilityLabel("Generating plan")
                Text(message, role: .titleMedium)
                    .accessibilityAddTraits(.isHeader)
                Text("This can take a minute.", role: .bodySmall, colorRole: .onSurfaceVariant)
            }
        }
    }

    private func reviewView(_ review: PlanProposalReview) -> some View {
        VStack(alignment: .leading, spacing: GeneratedTokens.Spacing.md) {
            Text(review.summary, role: .titleMedium)
            Card {
                VStack(alignment: .leading, spacing: GeneratedTokens.Spacing.sm) {
                    Text("Why this plan", role: .titleSmall)
                    Text(review.rationale, role: .bodyMedium)
                }
            }
            ForEach(review.weeks) { week in
                Card {
                    VStack(alignment: .leading, spacing: GeneratedTokens.Spacing.sm) {
                        Text(week.title, role: .titleMedium)
                            .accessibilityAddTraits(.isHeader)
                        Text(week.loadText, role: .labelMedium, colorRole: .onSurfaceVariant)
                        ForEach(week.days) { day in
                            VStack(alignment: .leading, spacing: 2) {
                                Text(
                                    day.dateText,
                                    role: .labelSmall,
                                    colorRole: .onSurfaceVariant,
                                    monospacedDigits: true
                                )
                                Text(day.title, role: .titleSmall)
                                Text(day.detail, role: .bodySmall, colorRole: .onSurfaceVariant)
                            }
                            .frame(maxWidth: .infinity, alignment: .leading)
                            .accessibilityElement(children: .combine)
                        }
                    }
                }
            }
            if let error = model.actionError {
                Banner("Couldn't save your decision", message: error, kind: .error)
            }
            if model.isSubmittingAction {
                ProgressView()
                    .accessibilityLabel("Saving your decision")
            }
            ViewThatFits(in: .horizontal) {
                HStack(spacing: GeneratedTokens.Spacing.sm) {
                    acceptButton
                    rejectButton
                }
                VStack(alignment: .leading, spacing: GeneratedTokens.Spacing.sm) {
                    acceptButton
                    rejectButton
                }
            }
        }
    }

    private var acceptButton: some View {
        Button("Accept plan", variant: .filled) {
            Task { await model.accept() }
        }
        .disabled(model.isSubmittingAction)
    }

    private var rejectButton: some View {
        Button("Reject", variant: .outlined) {
            Task { await model.reject() }
        }
        .disabled(model.isSubmittingAction)
    }

    private func decisionView(title: String, message: String, symbol: FuelstrideSymbol) -> some View {
        Card {
            VStack(alignment: .leading, spacing: GeneratedTokens.Spacing.md) {
                HStack(spacing: GeneratedTokens.Spacing.sm) {
                    Icon(symbol, size: 22, colorRole: .primary)
                    Text(title, role: .titleLarge)
                        .accessibilityAddTraits(.isHeader)
                }
                Text(message, role: .bodyMedium)
                Button("Done", variant: .filled, fillsWidth: true) {
                    onClose()
                }
            }
        }
    }

    private func errorTitle(_ error: LoadError) -> String {
        switch error {
        case .offline: "You're offline"
        case .api: "Couldn't build the plan"
        }
    }

    private func errorMessage(_ error: LoadError) -> String {
        switch error {
        case .offline:
            "Connect to the internet and try again."
        case .api(let apiError):
            apiError.message
        }
    }
}
