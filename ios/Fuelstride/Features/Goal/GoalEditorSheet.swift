import FuelstrideDesign
import FuelstrideKit
import SwiftUI

/// Changes or adds the goal, then offers a new plan: saving never rewrites one.
struct GoalEditorSheet: View {
    let model: GoalEditorViewModel
    let feature: GoalFeature?
    let onClose: () -> Void

    @State private var planModel: PlanModelItem?

    var body: some View {
        Sheet(title, onClose: onClose) {
            switch model.phase {
            case .loading:
                SettingsProgressRow(message: "Loading your goal")
            case .failed(let error):
                Banner(
                    "Couldn't load your goal",
                    message: message(for: error),
                    kind: .error,
                    actionTitle: "Try again"
                ) {
                    Task { await model.load() }
                }
            case .form(let isAdding):
                formContent(isAdding: isAdding)
            case .saved:
                savedContent
            }
        }
        .energy(.stride)
        .task {
            if model.phase == .loading {
                await model.load()
            }
        }
        .sheet(item: $planModel) { item in
            PlanGenerationScreen(model: item.model) {
                planModel = nil
                NotificationCenter.default.post(name: .goalChanged, object: nil)
                onClose()
            }
        }
    }

    private var title: String {
        model.phase == .form(isAdding: true) ? "Add a goal" : "Your goal"
    }

    @ViewBuilder
    private func formContent(isAdding: Bool) -> some View {
        if let blocked = model.blocked {
            Banner(
                "This is your saved goal",
                message: blocked == .offline
                    ? "You're offline, so it can't be changed now."
                    : "It couldn't be refreshed, so it can't be changed now.",
                kind: .info,
                actionTitle: "Try again"
            ) {
                Task { await model.load() }
            }
        }
        VStack(alignment: .leading, spacing: GeneratedTokens.Spacing.lg) {
            GoalFormFields(model: model.form)
        }
        .disabled(!model.canSave)
        if let error = model.form.error {
            Banner("Couldn't save your goal", message: error.message, kind: .error)
        }
        Button(isAdding ? "Add goal" : "Save goal", variant: .filled, fillsWidth: true) {
            Task { await model.save() }
        }
        .disabled(!model.canSave || model.form.isLoading)
        if model.form.isLoading {
            SettingsProgressRow(message: "Saving your goal")
        }
    }

    @ViewBuilder
    private var savedContent: some View {
        Statement("Goal saved.")
        Text(
            "Energy targets and the coach use it now. Saving doesn't change your training plan.",
            role: .bodyLarge
        )
        if let training = feature?.training {
            EnergyFilledButton(title: "Generate a new plan", energy: .stride) {
                Task { planModel = await PlanModelItem(training: training) }
            }
        }
        Button("Done", variant: .tonal, fillsWidth: true, action: onClose)
    }

    private func message(for error: LoadError) -> String {
        switch error {
        case .offline: "You're offline. Connect to the internet and try again."
        case .api(let apiError): apiError.message
        }
    }
}

private struct PlanModelItem: Identifiable {
    let model: PlanGenerationViewModel
    var id: ObjectIdentifier { ObjectIdentifier(model) }

    /// The plan in use is read first, so the proposal can be shown beside it.
    @MainActor
    init(training: any TrainServicing) async {
        var current: TrainingPlan?
        for await update in training.activePlan() {
            if case .content(let plan, _) = update {
                current = plan
            }
        }
        model = PlanGenerationViewModel(service: training, currentPlan: current)
    }
}
