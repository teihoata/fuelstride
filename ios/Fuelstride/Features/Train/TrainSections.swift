import FuelstrideDesign
import FuelstrideKit
import SwiftUI

/// One planned session in a list: its intensity edge, date, title, detail and status.
struct TrainPlanRow: View {
    let model: TrainViewModel
    let row: TrainPlannedRow
    let namespace: Namespace.ID
    let idPrefix: String

    var body: some View {
        DetailLink(id: "\(idPrefix)-\(row.id)", namespace: namespace) {
            PlannedWorkoutDetailView(workoutId: row.id, service: model.service)
        } label: {
            HStack(alignment: .top, spacing: GeneratedTokens.Spacing.md) {
                VStack(alignment: .leading, spacing: 2) {
                    Text(row.dateText, role: .eyebrow, colorRole: .onSurfaceVariant, monospacedDigits: true)
                    Text(row.title, role: .titleMedium)
                    Text(row.detail, role: .bodySmall, colorRole: .onSurfaceVariant)
                    Text(row.statusLabel, role: .labelMedium, colorRole: .primary)
                }
                Spacer(minLength: GeneratedTokens.Spacing.sm)
                Icon(.chevronRight, size: 14, colorRole: .onSurfaceVariant)
            }
            .padding(.leading, GeneratedTokens.Spacing.lg)
            .overlay(alignment: .leading) {
                IntensityEdge(intensity: row.intensity)
                    .clipShape(ShapeScale.full.roundedRectangle)
            }
            .padding(.vertical, GeneratedTokens.Spacing.xs)
            .frame(minHeight: 44)
            .contentShape(Rectangle())
        }
        .accessibilityElement(children: .combine)
    }
}

struct TrainTrendsSection: View {
    let trends: TrainTrends

    var body: some View {
        VStack(alignment: .leading, spacing: GeneratedTokens.Spacing.md) {
            TrainSectionTitle("Trends")
            TrendChart("Training load", points: trends.loadPoints)
            if let average = trends.averageWeeklyLoadText {
                Text(average, role: .bodySmall, colorRole: .onSurfaceVariant, monospacedDigits: true)
            }
            TrendChart("Fitness", points: trends.fitnessPoints, unit: "load")
            TrendChart("Fatigue", points: trends.fatiguePoints, unit: "load", colorRole: .secondary)
            Text(
                "Fitness is your 42-day load; fatigue is your 7-day load.",
                role: .bodySmall,
                colorRole: .onSurfaceVariant
            )
            TrendChart("Weekly volume", points: trends.volumePoints, unit: trends.volumeUnit)
        }
    }
}

struct TrainHistorySection: View {
    let model: TrainViewModel
    let content: TrainContent
    let namespace: Namespace.ID

    var body: some View {
        VStack(alignment: .leading, spacing: GeneratedTokens.Spacing.md) {
            TrainSectionTitle("History")
            if content.history.isEmpty {
                Card {
                    Text(
                        content.historyMessage ?? "No completed workouts yet.",
                        role: .bodyMedium,
                        colorRole: .onSurfaceVariant
                    )
                }
            } else {
                ForEach(content.history) { row in
                    DetailLink(id: row.id, namespace: namespace) {
                        WorkoutDetailView(workoutId: row.id, service: model.service)
                    } label: {
                        TrainHistoryRow(row: row)
                    }
                    .accessibilityElement(children: .combine)
                }
            }
        }
    }
}

/// A completed workout: a sport glyph on a Stride scallop, the distance or duration in bold and
/// the source above it.
struct TrainHistoryRow: View {
    let row: TrainWorkoutRow

    @Environment(\.dynamicTypeSize) private var dynamicTypeSize

    var body: some View {
        Card {
            layout {
                ScallopBadge(
                    symbol: SportSymbol.symbol(for: row.sport),
                    isFilled: true,
                    size: 56,
                    accessibilityLabel: TrainingFormat.sportLabel(row.sport)
                )
                .accessibilityHidden(true)
                VStack(alignment: .leading, spacing: 2) {
                    Text(row.sourceAttribution, role: .eyebrow, colorRole: .onSurfaceVariant)
                        .fixedSize(horizontal: false, vertical: true)
                    Text(row.headline, role: .headlineSmall, monospacedDigits: true)
                    Text(TrainingFormat.sportLabel(row.sport), role: .labelLarge)
                    Text(row.detail, role: .bodySmall, colorRole: .onSurfaceVariant)
                }
                .frame(maxWidth: .infinity, alignment: .leading)
            }
        }
        .contentShape(Rectangle())
    }

    private var layout: AnyLayout {
        dynamicTypeSize.isAccessibilitySize
            ? AnyLayout(VStackLayout(alignment: .leading, spacing: GeneratedTokens.Spacing.md))
            : AnyLayout(HStackLayout(spacing: GeneratedTokens.Spacing.md))
    }
}

enum SportSymbol {
    private static let symbols: [Sport: FuelstrideSymbol] = [
        .run: .train, .trailRun: .train, .ride: .ride, .virtualRide: .ride, .swim: .swim,
        .openWaterSwim: .swim, .walk: .steps, .hike: .hike, .row: .row, .strength: .workout,
        .yoga: .yoga, .pilates: .pilates, .hiit: .hiit, .ski: .ski, .paddle: .paddle,
        .teamSport: .teamSport, .other: .workout
    ]

    static func symbol(for sport: Sport) -> FuelstrideSymbol {
        symbols[sport] ?? .workout
    }
}
