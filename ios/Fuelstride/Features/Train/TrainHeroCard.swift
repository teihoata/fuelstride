import FuelstrideDesign
import FuelstrideKit
import SwiftUI

/// One of the selected day's sessions: an intensity edge, the duration large, Done and Skip. The
/// first is the screen's hero card; any others are ordinary cards.
struct TrainSessionCard: View {
    let model: TrainViewModel
    let row: TrainPlannedRow
    let today: String
    let namespace: Namespace.ID
    var isHero = true

    var body: some View {
        Group {
            if isHero {
                HeroCard { column }
                    .overlay(alignment: .leading) { IntensityEdge(intensity: row.intensity) }
                    .clipShape(heroCardShape)
            } else {
                Card { column }
                    .overlay(alignment: .leading) { IntensityEdge(intensity: row.intensity) }
                    .clipShape(ShapeScale.lg.roundedRectangle)
            }
        }
    }

    private var column: some View {
        VStack(alignment: .leading, spacing: GeneratedTokens.Spacing.md) {
            DetailLink(id: row.id, namespace: namespace) {
                PlannedWorkoutDetailView(workoutId: row.id, service: model.service)
            } label: {
                summary
            }
            .accessibilityElement(children: .combine)
            actions
            if let moved = model.moved, moved.workoutId == row.id {
                TrainMovedNote(model: model, moved: moved)
            }
        }
        .padding(.leading, GeneratedTokens.Spacing.sm)
    }

    private var summary: some View {
        VStack(alignment: .leading, spacing: GeneratedTokens.Spacing.xs) {
            Text(eyebrow, role: .eyebrow, colorRole: .onSurfaceVariant)
                .fixedSize(horizontal: false, vertical: true)
            Text(row.title, role: .headlineSmall)
                .fixedSize(horizontal: false, vertical: true)
            HeroNumber(value: row.durationMinutes, unit: "min", role: .heroSmall)
            if !row.purpose.isEmpty {
                Text(row.purpose, role: .bodyLarge, colorRole: .onSurfaceVariant)
                    .fixedSize(horizontal: false, vertical: true)
            }
        }
        .frame(maxWidth: .infinity, alignment: .leading)
        .contentShape(Rectangle())
    }

    private var eyebrow: String {
        let day = TrainDates.weekdayName(row.date)
        guard let intensity = row.intensity else { return day }
        let zone = TrainIntensity.zone(for: intensity).map { " · Zone \($0)" } ?? ""
        return "\(day) · \(TrainingFormat.intensityLabel(intensity))\(zone)"
    }

    @ViewBuilder
    private var actions: some View {
        switch row.status {
        case .planned:
            ViewThatFits(in: .horizontal) {
                HStack(spacing: GeneratedTokens.Spacing.sm) { actionButtons }
                VStack(alignment: .leading, spacing: GeneratedTokens.Spacing.sm) { actionButtons }
            }
        case .done:
            HStack(spacing: GeneratedTokens.Spacing.sm) {
                ScallopBadge(symbol: .check, isFilled: true, size: 48, accessibilityLabel: "Session")
                Text(row.statusLabel, role: .titleLarge)
            }
            .accessibilityElement(children: .combine)
        case .skipped, .moved:
            Text(row.statusLabel, role: .titleMedium, colorRole: .onSurfaceVariant)
        }
    }

    @ViewBuilder
    private var actionButtons: some View {
        // A session still to come cannot have been done yet.
        if row.date <= today {
            Button("Done", variant: .filled) {
                Task { await model.markDone(row.id) }
            }
            .disabled(model.updatingWorkoutId != nil)
        }
        Button("Skip", variant: .tonal) {
            Task { await model.skip(row.id) }
        }
        .disabled(model.updatingWorkoutId != nil)
        Button("Move", variant: .text) {
            Task { await model.openMove(row.id) }
        }
        .disabled(model.updatingWorkoutId != nil)
    }
}

/// The 6-point bar down a card's leading edge, in the zone colour of its target.
struct IntensityEdge: View {
    let intensity: WorkoutIntensity?

    @Environment(\.scheme) private var scheme

    var body: some View {
        Rectangle()
            .fill(color)
            .frame(width: 6)
            .accessibilityHidden(true)
    }

    private var color: Color {
        let zone = intensity.flatMap(TrainIntensity.zone).flatMap(HeartRateZone.init(rawValue:))
        return zone.map { scheme.dataColor($0.color) } ?? scheme.containerColor(.stride)
    }
}

/// The card for a day with nothing planned: a rest day, or no plan at all.
struct TrainQuietDayCard: View {
    let content: TrainContent
    let onGenerate: (Proposal?) -> Void

    var body: some View {
        HeroCard {
            VStack(alignment: .leading, spacing: GeneratedTokens.Spacing.md) {
                Text(TrainDates.weekdayName(content.selectedDate), role: .eyebrow, colorRole: .onSurfaceVariant)
                if content.hasPlan {
                    Statement("Rest. You earned it.")
                } else {
                    Statement("Nothing planned. Let's change that.")
                }
                Text(
                    content.selectedDayMessage ?? "Rest day — no session planned.",
                    role: .bodyLarge,
                    colorRole: .onSurfaceVariant
                )
                if !content.hasPlan {
                    Button(content.generateButtonTitle, variant: .filled, fillsWidth: true) {
                        onGenerate(nil)
                    }
                }
            }
        }
    }
}
