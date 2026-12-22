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
                WorkoutLoadingView(label: "Loading planned workout")
            case .empty:
                Screen {
                    EmptyState(
                        title: "Workout not found",
                        message: "This session is not in your active plan.",
                        systemImage: .plan,
                        shape: .chevron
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
        .modifier(HeroNavigationBar(isHero: hasHero))
        .energy(.stride)
        .task {
            await model.loadIfNeeded()
        }
    }

    private var hasHero: Bool {
        switch model.state {
        case .loading, .content: true
        case .empty, .error: false
        }
    }

    private func contentView(_ content: PlannedWorkoutDetailContent) -> some View {
        let seconds = content.durationMinutes * 60
        let number = WorkoutHero.make(distanceM: content.distanceM, durationS: seconds)
        return HeroScreen(.stride) {
            Text("\(content.dateText) · \(content.statusLabel)", role: .eyebrow, monospacedDigits: true)
            Text(content.title, role: .headlineMedium)
                .fixedSize(horizontal: false, vertical: true)
                .accessibilityAddTraits(.isHeader)
            WorkoutHeroNumber(
                eyebrow: number.kind == .distance ? "Distance" : "Duration",
                number: number,
                distanceM: content.distanceM,
                durationS: seconds
            )
            Text(content.summaryText, role: .labelLarge)
                .padding(.bottom, GeneratedTokens.Spacing.xl)
        } content: {
            HeroCard {
                VStack(alignment: .leading, spacing: GeneratedTokens.Spacing.sm) {
                    Text("Purpose", role: .eyebrow, colorRole: .onSurfaceVariant)
                    Text(content.purpose, role: .headlineSmall)
                        .fixedSize(horizontal: false, vertical: true)
                    HStack {
                        Text("Intensity", role: .bodyMedium, colorRole: .onSurfaceVariant)
                        Spacer(minLength: GeneratedTokens.Spacing.sm)
                        Text(content.intensityLabel, role: .titleMedium)
                    }
                    .accessibilityElement(children: .combine)
                }
                .padding(.leading, GeneratedTokens.Spacing.sm)
            }
            .overlay(alignment: .leading) {
                IntensityEdge(intensity: content.intensity)
            }
            .clipShape(heroCardShape)
            stepsSection(content.steps)
        }
    }

    private func stepsSection(_ steps: [PlannedStepRow]) -> some View {
        VStack(alignment: .leading, spacing: GeneratedTokens.Spacing.md) {
            TrainSectionTitle("Steps")
            if steps.isEmpty {
                Text("No steps listed for this session.", role: .bodyMedium, colorRole: .onSurfaceVariant)
            } else {
                ForEach(steps) { step in
                    Card {
                        HStack(alignment: .top, spacing: GeneratedTokens.Spacing.md) {
                            ScallopBadge(
                                text: "\(step.id + 1)",
                                isFilled: true,
                                size: 48,
                                accessibilityLabel: "Step \(step.id + 1)"
                            )
                            .accessibilityHidden(true)
                            VStack(alignment: .leading, spacing: 2) {
                                Text(step.title, role: .titleMedium)
                                if !step.detail.isEmpty {
                                    Text(
                                        step.detail,
                                        role: .bodyMedium,
                                        colorRole: .onSurfaceVariant,
                                        monospacedDigits: true
                                    )
                                }
                            }
                            .frame(maxWidth: .infinity, alignment: .leading)
                        }
                    }
                    .accessibilityElement(children: .combine)
                    .accessibilityLabel("Step \(step.id + 1), \(step.title), \(step.detail)")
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
