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
            var currentPlan: TrainingPlan?
            if case .content(let plan, _)? = trainModel?.planState {
                currentPlan = plan
            }
            _model = State(initialValue: PlanGenerationViewModel(
                service: service,
                initialProposal: initialProposal,
                currentPlan: currentPlan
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
    @State private var isShowingAI = false

    var body: some View {
        Sheet("Generate a plan", onClose: onClose) {
            switch model.state {
            case .loading:
                loadingView
            case .empty:
                EmptyState(
                    title: "No active goal",
                    message: "Add a goal before generating a training plan.",
                    systemImage: .plan,
                    shape: .chevron
                )
            case .error(let error):
                errorView(error)
            case .goal(let goal):
                goalView(goal)
            case .generating(let message):
                generatingView(message)
            case .review(let review):
                reviewView(review)
            case .accepted(let message):
                decisionView(title: "Plan accepted", statement: "Locked in. Go well.", message: message)
            case .rejected(let message):
                decisionView(title: "Proposal rejected", statement: "No change. Carry on.", message: message)
            }
        }
        .energy(.stride)
        .task {
            await model.loadIfNeeded()
        }
        .sheet(isPresented: $isShowingAI) {
            SettingsAiKeySheet()
        }
    }

    @ViewBuilder
    private func errorView(_ error: LoadError) -> some View {
        if isAIUnavailable(error) {
            VStack(spacing: GeneratedTokens.Spacing.md) {
                EmptyState(
                    title: errorTitle(error),
                    message: "Add your own Gemini or Claude key to generate a training plan.",
                    systemImage: .plan
                )
                EnergyFilledButton(title: "Connect an AI", energy: .stride) {
                    isShowingAI = true
                }
                EnergyTextButton(title: "Try again", energy: .stride) {
                    Task { await model.reload() }
                }
            }
            .energy(.stride)
        } else {
            ErrorState(
                title: errorTitle(error),
                message: errorMessage(error),
                systemImage: .warning,
                retryTitle: "Try again"
            ) {
                Task { await model.reload() }
            }
        }
    }

    private func isAIUnavailable(_ error: LoadError) -> Bool {
        if case .api(let apiError) = error {
            return apiError.code == .featureUnavailable
        }
        return false
    }

    private var loadingView: some View {
        VStack(alignment: .leading, spacing: GeneratedTokens.Spacing.md) {
            PlanFieldHeader(eyebrow: "New plan", statement: "Reading your goal.")
            Skeleton(width: 220, height: 24, shape: .sm, label: "Loading goal")
            Skeleton(height: 120, shape: .lg, label: "Loading goal details")
        }
    }

    private func goalView(_ goal: TrainGoalSummary) -> some View {
        VStack(alignment: .leading, spacing: GeneratedTokens.Spacing.md) {
            PlanFieldHeader(eyebrow: "Your goal", statement: "Aim set. Let's build.")
            HeroCard {
                VStack(alignment: .leading, spacing: GeneratedTokens.Spacing.sm) {
                    Text(goal.kindLabel, role: .eyebrow, colorRole: .onSurfaceVariant)
                    Text(goal.title, role: .headlineSmall)
                        .accessibilityAddTraits(.isHeader)
                    if let sport = goal.sportLabel {
                        Text("Sport: \(sport)", role: .bodyLarge)
                    }
                    if let target = goal.targetDateText {
                        Text("Target date: \(target)", role: .bodyLarge, monospacedDigits: true)
                    }
                    Text(goal.availabilityText, role: .bodyLarge)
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
        VStack(alignment: .leading, spacing: GeneratedTokens.Spacing.md) {
            PlanFieldHeader(eyebrow: "New plan", statement: "Hang tight.", showsProgress: true)
            Text(message, role: .titleMedium)
            Text("This can take a minute.", role: .bodyMedium, colorRole: .onSurfaceVariant)
        }
    }

    private func reviewView(_ review: PlanProposalReview) -> some View {
        VStack(alignment: .leading, spacing: GeneratedTokens.Spacing.md) {
            PlanFieldHeader(eyebrow: "Proposal", statement: "Your new weeks.")
            Text(review.summary, role: .titleLarge)
                .fixedSize(horizontal: false, vertical: true)
            Card {
                VStack(alignment: .leading, spacing: GeneratedTokens.Spacing.sm) {
                    Text("Why this plan", role: .eyebrow, colorRole: .onSurfaceVariant)
                    Text(review.rationale, role: .bodyMedium)
                }
            }
            ProposalWeekCards(changes: review.changes)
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
        Button("Reject", variant: .tonal) {
            Task { await model.reject() }
        }
        .disabled(model.isSubmittingAction)
    }

    private func decisionView(
        title: String,
        statement: String,
        message: String
    ) -> some View {
        VStack(alignment: .leading, spacing: GeneratedTokens.Spacing.md) {
            PlanFieldHeader(eyebrow: title, statement: statement)
            Text(message, role: .bodyLarge)
            Button("Done", variant: .filled, fillsWidth: true) {
                onClose()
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
