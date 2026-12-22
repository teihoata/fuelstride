import FuelstrideDesign
import FuelstrideKit
import SwiftUI

/// The energy field heading each step of plan generation: an eyebrow over a statement.
struct PlanFieldHeader: View {
    let eyebrow: String
    let statement: String
    var showsProgress = false

    @Environment(\.isDesignFrozen) private var isFrozen

    var body: some View {
        VStack(alignment: .leading, spacing: GeneratedTokens.Spacing.md) {
            // Rendered images cannot draw a spinner.
            if showsProgress && isFrozen {
                TabGlyph(glyph: GeneratedTokens.Glyphs.appMark, isFilled: true, size: 56)
                    .foregroundStyle(Color(argb: GeneratedTokens.Fields.stride.onField))
                    .accessibilityLabel("Generating plan")
            } else if showsProgress {
                ProgressView()
                    .controlSize(.large)
                    .tint(Color(argb: GeneratedTokens.Fields.stride.onField))
                    .accessibilityLabel("Generating plan")
            }
            Text(eyebrow, role: .eyebrow)
            Statement(statement)
        }
        .onFieldContent()
        .padding(GeneratedTokens.Spacing.xl)
        .frame(maxWidth: .infinity, minHeight: 180, alignment: .bottomLeading)
        .background { EnergyField(.stride, showsScrim: true) }
        .clipShape(heroCardShape)
    }
}

/// One swipeable card for each proposed week, showing what is there now and what replaces it.
struct ProposalWeekCards: View {
    let changes: [PlanWeekChange]

    @Environment(\.isDesignFrozen) private var isFrozen

    var body: some View {
        // Rendered images cannot draw a scroll view, so they show the first weeks stacked.
        if isFrozen {
            VStack(spacing: GeneratedTokens.Spacing.md) {
                ForEach(changes.prefix(2)) { change in
                    ProposalWeekCard(change: change)
                }
            }
        } else {
            ScrollView(.horizontal, showsIndicators: false) {
                HStack(alignment: .top, spacing: GeneratedTokens.Spacing.md) {
                    ForEach(changes) { change in
                        ProposalWeekCard(change: change)
                            .containerRelativeFrame(.horizontal) { width, _ in
                                changes.count > 1 ? width * 0.9 : width
                            }
                    }
                }
                .scrollTargetLayout()
            }
            .scrollTargetBehavior(.viewAligned)
        }
    }
}

private struct ProposalWeekCard: View {
    let change: PlanWeekChange

    var body: some View {
        Card {
            VStack(alignment: .leading, spacing: GeneratedTokens.Spacing.md) {
                VStack(alignment: .leading, spacing: GeneratedTokens.Spacing.xs) {
                    Text(
                        "Week \(change.index) of \(change.weekCount)",
                        role: .eyebrow,
                        colorRole: .onSurfaceVariant
                    )
                    Text(change.focus, role: .headlineSmall)
                        .accessibilityAddTraits(.isHeader)
                }
                column(
                    title: "Before",
                    load: change.beforeLoad,
                    workouts: change.before,
                    isNew: false
                )
                Divider()
                column(title: "After", load: change.afterLoad, workouts: change.after, isNew: true)
            }
            .frame(maxWidth: .infinity, alignment: .leading)
        }
    }

    private func column(title: String, load: Double?, workouts: [PlannedWorkout], isNew: Bool) -> some View {
        VStack(alignment: .leading, spacing: GeneratedTokens.Spacing.sm) {
            Text(
                load.map { "\(title) · planned load \(TrainingFormat.number($0))" } ?? title,
                role: .eyebrow,
                colorRole: isNew ? .primary : .onSurfaceVariant
            )
            if workouts.isEmpty {
                Text("No sessions", role: .bodyMedium, colorRole: .onSurfaceVariant)
            }
            ForEach(workouts, id: \.id) { workout in
                VStack(alignment: .leading, spacing: 2) {
                    Text(
                        "\(TrainDates.weekdayName(workout.date)) \(TrainDates.dayMonth(workout.date))",
                        role: .labelSmall,
                        colorRole: .onSurfaceVariant
                    )
                    Text(
                        workout.title,
                        role: isNew ? .titleMedium : .bodyMedium,
                        colorRole: isNew ? .onSurface : .onSurfaceVariant
                    )
                    Text(detail(workout), role: .bodySmall, colorRole: .onSurfaceVariant)
                }
                .frame(maxWidth: .infinity, alignment: .leading)
                .accessibilityElement(children: .combine)
            }
        }
    }

    private func detail(_ workout: PlannedWorkout) -> String {
        [
            TrainingFormat.sportLabel(workout.sport),
            TrainingFormat.durationMinutesText(minutes: workout.durationMin),
            TrainingFormat.intensityLabel(workout.intensity)
        ].joined(separator: " · ")
    }
}
