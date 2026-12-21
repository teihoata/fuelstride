import FuelstrideDesign
import FuelstrideKit
import SwiftUI

/// Planned workout detail: purpose, intensity and steps.
struct PlannedWorkoutDetailView: View {
    @State private var model: PlannedWorkoutDetailViewModel

    init(workoutId: String, service: (any TrainServicing)?) {
        if let service {
            _model = State(initialValue: PlannedWorkoutDetailViewModel(
                workoutId: workoutId,
                service: service
            ))
        } else {
            _model = State(initialValue: PlannedWorkoutDetailViewModel(previewState: .loading))
        }
    }

    init(model: PlannedWorkoutDetailViewModel) {
        _model = State(initialValue: model)
    }

    var body: some View {
        Group {
            switch model.state {
            case .loading:
                Screen {
                    Text("Loading workout", role: .titleLarge)
                        .accessibilityAddTraits(.isHeader)
                    Skeleton(height: 24, shape: .sm, label: "Loading planned workout")
                    Skeleton(height: 80, shape: .md, label: "Loading planned workout details")
                }
            case .empty:
                Screen {
                    EmptyState(
                        title: "Workout not found",
                        message: "This session is not in your active plan.",
                        systemImage: .plan
                    )
                }
            case .error(let error):
                Screen {
                    ErrorState(
                        title: errorTitle(error),
                        message: errorMessage(error),
                        systemImage: .warning,
                        retryTitle: "Try again"
                    ) {
                        Task { await model.reload() }
                    }
                }
            case .content(let content):
                contentView(content)
            }
        }
        .navigationTitle("Planned workout")
        .task {
            await model.loadIfNeeded()
        }
    }

    private func contentView(_ content: PlannedWorkoutDetailContent) -> some View {
        Screen {
            Card {
                VStack(alignment: .leading, spacing: GeneratedTokens.Spacing.sm) {
                    Text(content.dateText, role: .labelLarge, colorRole: .onSurfaceVariant, monospacedDigits: true)
                    Text(content.title, role: .titleLarge)
                        .accessibilityAddTraits(.isHeader)
                    Text(content.summaryText, role: .bodyMedium, colorRole: .onSurfaceVariant)
                    Text(content.statusLabel, role: .labelLarge, colorRole: .primary)
                }
            }
            Card {
                VStack(alignment: .leading, spacing: GeneratedTokens.Spacing.sm) {
                    Text("Purpose", role: .titleMedium)
                    Text(content.purpose, role: .bodyLarge)
                    Divider()
                    HStack {
                        Text("Intensity", role: .bodyMedium, colorRole: .onSurfaceVariant)
                        Spacer(minLength: GeneratedTokens.Spacing.sm)
                        Text(content.intensityLabel, role: .labelLarge)
                    }
                    .accessibilityElement(children: .combine)
                }
            }
            Card {
                VStack(alignment: .leading, spacing: GeneratedTokens.Spacing.sm) {
                    Text("Steps", role: .titleMedium)
                        .accessibilityAddTraits(.isHeader)
                    if content.steps.isEmpty {
                        Text("No steps listed for this session.", role: .bodyMedium, colorRole: .onSurfaceVariant)
                    } else {
                        ForEach(content.steps) { step in
                            VStack(alignment: .leading, spacing: 2) {
                                Text(step.title, role: .titleSmall)
                                if !step.detail.isEmpty {
                                    Text(
                                        step.detail,
                                        role: .bodySmall,
                                        colorRole: .onSurfaceVariant,
                                        monospacedDigits: true
                                    )
                                }
                            }
                            .frame(maxWidth: .infinity, alignment: .leading)
                            .accessibilityElement(children: .combine)
                        }
                    }
                }
            }
        }
    }

    private func errorTitle(_ error: LoadError) -> String {
        switch error {
        case .offline: "You're offline"
        case .api: "Couldn't load the workout"
        }
    }

    private func errorMessage(_ error: LoadError) -> String {
        switch error {
        case .offline:
            "Connect to the internet and try again. Saved data will show when you reconnect."
        case .api(let apiError):
            apiError.message
        }
    }
}
