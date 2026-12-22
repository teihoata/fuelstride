import FuelstrideDesign
import FuelstrideKit
import SwiftUI

/// First sync: progress, the summary, retry on failure and continue.
struct FirstSyncStepView: View {
    let model: FirstSyncViewModel
    let onCompleted: () -> Void
    let onSignInAgain: () -> Void

    var body: some View {
        OnboardingStepScaffold(
            step: .firstSync,
            subtitle: "Fuelstride is getting your data ready."
        ) {
            switch model.state {
            case .idle, .running:
                progressCard
            case .succeeded(let summary):
                successContent(summary)
            case .failed(let error):
                failureContent(error)
            }
        }
        .task { await model.start() }
    }

    private var progressCard: some View {
        let current = model.progress ?? FirstSyncProgress(
            stage: "starting",
            detail: "Getting things ready",
            fraction: 0.05
        )
        return VStack(spacing: GeneratedTokens.Spacing.md) {
            ArcGauge(
                progress: current.fraction,
                value: (current.fraction * 100).rounded(),
                label: "Synced",
                unit: "percent",
                size: 220
            )
            Text(current.detail, role: .titleMedium)
                .multilineTextAlignment(.center)
            Text(
                "Keep the app open while this finishes.",
                role: .bodyMedium,
                colorRole: .onSurfaceVariant
            )
            .multilineTextAlignment(.center)
        }
        .frame(maxWidth: .infinity)
    }

    @ViewBuilder
    private func successContent(_ summary: FirstSyncSummary) -> some View {
        Banner(
            "Setup complete",
            message: "Your account, sources and AI settings are ready.",
            kind: .success
        )
        Card {
            VStack(alignment: .leading, spacing: GeneratedTokens.Spacing.sm) {
                ForEach(summary.lines, id: \.self) { line in
                    HStack(alignment: .top, spacing: GeneratedTokens.Spacing.sm) {
                        Icon(.check, size: 16, colorRole: .primary)
                        Text(line, role: .bodyMedium)
                    }
                }
            }
        }
        Button("Continue", variant: .filled, fillsWidth: true) {
            if model.continueToPlan() {
                onCompleted()
            }
        }
    }

    @ViewBuilder
    private func failureContent(_ error: OnboardingError) -> some View {
        OnboardingErrorBanner(
            "Couldn't finish the first sync",
            error: error,
            onSignInAgain: onSignInAgain
        )
        Button("Try again", variant: .filled, fillsWidth: true) {
            Task { @MainActor in await model.start() }
        }
        Button("Continue without syncing", variant: .text) {
            if model.skip() {
                onCompleted()
            }
        }
    }
}
