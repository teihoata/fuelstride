import FuelstrideDesign
import FuelstrideKit
import SwiftUI

/// Completed workout detail: duration, distance, heart rate, power and zone bar.
struct WorkoutDetailView: View {
    @State private var model: WorkoutDetailViewModel

    init(workoutId: String, service: (any TrainServicing)?) {
        if let service {
            _model = State(initialValue: WorkoutDetailViewModel(workoutId: workoutId, service: service))
        } else {
            _model = State(initialValue: WorkoutDetailViewModel(previewState: .loading))
        }
    }

    init(model: WorkoutDetailViewModel) {
        _model = State(initialValue: model)
    }

    var body: some View {
        Group {
            switch model.state {
            case .loading:
                Screen {
                    Text("Loading workout", role: .titleLarge)
                        .accessibilityAddTraits(.isHeader)
                    Skeleton(height: 28, shape: .sm, label: "Loading workout title")
                    Skeleton(height: 120, shape: .md, label: "Loading workout metrics")
                }
            case .empty:
                Screen {
                    EmptyState(
                        title: "Workout not found",
                        message: "This workout is no longer available.",
                        systemImage: .workout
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
        .navigationTitle("Workout")
        .task {
            await model.loadIfNeeded()
        }
    }

    private func contentView(_ content: WorkoutDetailContent) -> some View {
        Screen {
            VStack(alignment: .leading, spacing: GeneratedTokens.Spacing.xs) {
                Text(content.subtitle, role: .labelLarge, colorRole: .onSurfaceVariant, monospacedDigits: true)
                Text(content.title, role: .headlineSmall)
                    .accessibilityAddTraits(.isHeader)
                Text(content.sourceAttribution, role: .labelMedium, colorRole: .onSurfaceVariant)
            }
            metricsGrid(content)
            zoneSection(content)
            if let notes = content.notes, !notes.isEmpty {
                Card {
                    VStack(alignment: .leading, spacing: GeneratedTokens.Spacing.sm) {
                        Text("Notes", role: .titleMedium)
                        Text(notes, role: .bodyMedium)
                    }
                }
            }
        }
    }

    private func metricsGrid(_ content: WorkoutDetailContent) -> some View {
        LazyVGrid(
            columns: [GridItem(.adaptive(minimum: 150), spacing: GeneratedTokens.Spacing.md)],
            alignment: .leading,
            spacing: GeneratedTokens.Spacing.md
        ) {
            MetricTile("Duration", value: content.durationText, systemImage: .time)
            if let distance = content.distanceText {
                MetricTile("Distance", value: distance, systemImage: .distance)
            }
            if let averageHr = content.averageHeartRateText {
                MetricTile("Average heart rate", value: averageHr, systemImage: .heart, colorRole: .error)
            }
            if let maxHr = content.maxHeartRateText {
                MetricTile("Max heart rate", value: maxHr, systemImage: .heart, colorRole: .error)
            }
            if let power = content.averagePowerText {
                MetricTile("Average power", value: power, systemImage: .energy)
            }
            if let normPower = content.normalisedPowerText {
                MetricTile("Normalised power", value: normPower, systemImage: .energy)
            }
            if let cadence = content.cadenceText {
                MetricTile("Cadence", value: cadence, systemImage: .steps)
            }
            if let energy = content.energyText {
                MetricTile("Energy", value: energy, systemImage: .energy, colorRole: .tertiary)
            }
            if let elevation = content.elevationText {
                MetricTile("Elevation gain", value: elevation, systemImage: .trend)
            }
            if let load = content.loadText {
                MetricTile("Load", value: load, systemImage: .trend)
            }
        }
    }

    @ViewBuilder
    private func zoneSection(_ content: WorkoutDetailContent) -> some View {
        if let zones = content.zoneSeconds {
            ZoneBar(zones, title: "Heart rate zones")
        } else {
            Card {
                Text("No heart-rate zone data for this workout.", role: .bodyMedium, colorRole: .onSurfaceVariant)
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
