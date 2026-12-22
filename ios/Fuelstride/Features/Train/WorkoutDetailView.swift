import FuelstrideDesign
import FuelstrideKit
import SwiftUI

/// Completed workout detail: duration, distance, heart rate, power and zone bar.
struct WorkoutDetailView: View {
    @State private var model: WorkoutDetailViewModel
    @Environment(\.dynamicTypeSize) private var dynamicTypeSize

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
                WorkoutLoadingView(label: "Loading workout")
            case .empty:
                Screen {
                    EmptyState(
                        title: "Workout not found",
                        message: "This workout is no longer available.",
                        systemImage: .workout,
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
        .navigationTitle("Workout")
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

    private func contentView(_ content: WorkoutDetailContent) -> some View {
        let number = WorkoutHero.make(distanceM: content.distanceM, durationS: content.durationS)
        return HeroScreen(.stride) {
            Text(content.subtitle, role: .eyebrow)
            Text(content.title, role: .headlineMedium)
                .accessibilityAddTraits(.isHeader)
            WorkoutHeroNumber(
                eyebrow: number.kind == .distance ? "Distance" : "Duration",
                number: number,
                distanceM: content.distanceM,
                durationS: content.durationS
            )
            Text(content.sourceAttribution, role: .eyebrow)
                .padding(.bottom, GeneratedTokens.Spacing.xl)
        } content: {
            zoneSection(content)
            metricsGrid(content, heroKind: number.kind)
            if let notes = content.notes, !notes.isEmpty {
                Card {
                    VStack(alignment: .leading, spacing: GeneratedTokens.Spacing.sm) {
                        Text("Notes", role: .eyebrow, colorRole: .onSurfaceVariant)
                        Text(notes, role: .bodyLarge)
                    }
                }
            }
        }
    }

    private func metricsGrid(_ content: WorkoutDetailContent, heroKind: WorkoutHero.Kind) -> some View {
        LazyVGrid(
            // One column at accessibility sizes, so a tile's words never break.
            columns: dynamicTypeSize.isAccessibilitySize
                ? [GridItem(.flexible())]
                : [GridItem(.adaptive(minimum: 150), spacing: GeneratedTokens.Spacing.md)],
            alignment: .leading,
            spacing: GeneratedTokens.Spacing.md
        ) {
            if heroKind != .duration {
                MetricTile("Duration", value: content.durationText, systemImage: .time)
            }
            if heroKind != .distance, let distance = content.distanceText {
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

/// The hero's main number, rolling up to the distance or duration.
struct WorkoutHeroNumber: View {
    let eyebrow: String
    let number: WorkoutHero
    let distanceM: Double?
    let durationS: Double

    var body: some View {
        HeroNumber(
            eyebrow: eyebrow,
            value: number.kind == .distance ? (distanceM ?? 0) : durationS,
            format: { [kind = number.kind] value in
                kind == .distance
                    ? WorkoutHero.make(distanceM: value, durationS: 0).text
                    : WorkoutHero.make(distanceM: nil, durationS: value).text
            },
            unit: number.unit
        )
    }
}

/// Skeletons in the shape of a workout's hero and cards.
struct WorkoutLoadingView: View {
    let label: String

    var body: some View {
        HeroScreen(.stride) {
            Skeleton(width: 160, height: 12, label: label)
            Skeleton(width: 220, height: 28, shape: .sm, label: "Loading workout title")
            Skeleton(width: 240, height: 96, shape: .md, label: "Loading main number")
                .padding(.bottom, GeneratedTokens.Spacing.xl)
        } content: {
            Skeleton(height: 120, shape: .lg, label: "Loading workout metrics")
            Skeleton(height: 120, shape: .lg, label: "Loading workout details")
        }
    }
}
