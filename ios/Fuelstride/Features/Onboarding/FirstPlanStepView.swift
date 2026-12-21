import FuelstrideDesign
import FuelstrideKit
import SwiftUI

/// The first plan offer: generate it, or leave it for later.
struct FirstPlanStepView: View {
    let model: FirstPlanViewModel
    let onFinish: () -> Void
    let onSignInAgain: () -> Void

    var body: some View {
        OnboardingStepScaffold(
            step: .firstPlan,
            title: "Your first plan",
            subtitle: "We can build a training plan from your goal and availability. "
                + "You'll review it on Train before anything changes."
        ) {
            switch model.outcome {
            case .requested:
                requestedContent
            case .skipped:
                skippedContent
            case nil:
                offerContent
            }
        }
        .task { model.prepare() }
    }

    @ViewBuilder
    private var requestedContent: some View {
        Banner(
            "Plan generation started",
            message: "Your plan will be ready to review on Train. We'll let you know when it's ready.",
            kind: .success
        )
        Button("Start using Fuelstride", variant: .filled, fillsWidth: true, action: onFinish)
    }

    @ViewBuilder
    private var skippedContent: some View {
        Banner(
            "Plan later",
            message: "You can create a plan any time from Train.",
            kind: .info
        )
        Button("Start using Fuelstride", variant: .filled, fillsWidth: true, action: onFinish)
    }

    @ViewBuilder
    private var offerContent: some View {
        Card {
            VStack(alignment: .leading, spacing: GeneratedTokens.Spacing.sm) {
                Text("Goal", role: .labelLarge, colorRole: .onSurfaceVariant)
                Text(model.goalTitle ?? "Your training goal", role: .titleMedium)
                Text(
                    "The plan adapts to your availability and the data you connect.",
                    role: .bodyMedium,
                    colorRole: .onSurfaceVariant
                )
            }
        }
        OnboardingErrorBanner(
            "Couldn't start your plan",
            error: model.error,
            onSignInAgain: onSignInAgain
        )
        Button("Generate my plan", variant: .filled, fillsWidth: true) {
            Task { @MainActor in _ = await model.generate() }
        }
        .disabled(model.isLoading)
        if model.isLoading {
            OnboardingLoadingRow(message: "Starting your plan")
        }
        Button("Maybe later", variant: .outlined, fillsWidth: true) {
            if model.skip() {
                onFinish()
            }
        }
        .disabled(model.isLoading)
    }
}
