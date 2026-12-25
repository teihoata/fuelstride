import FuelstrideDesign
import FuelstrideKit
import SwiftUI

/// One week's review from top to bottom.
struct WeeklyReviewContent: View {
    let review: WeeklyReview
    var onAct: (ReviewSuggestion) -> Void = { _ in }
    var onPrevious: () -> Void = {}
    var onNext: () -> Void = {}

    /// Fewer points than this make a line that says nothing.
    private static let minimumPoints = 3

    var body: some View {
        Screen(review.findings.first?.area.energy ?? .stride) {
            hero
        } content: {
            ForEach(Array(review.findings.dropFirst().enumerated()), id: \.offset) { _, finding in
                ReviewFindingCard(finding: finding)
            }
            if let suggestion = review.suggestion {
                ReviewSuggestionCard(suggestion: suggestion) { onAct(suggestion) }
            }
            ReviewTiles(tiles: ReviewText.tiles(review))
            charts
            weekButtons
        }
    }

    @ViewBuilder
    private var hero: some View {
        Text(ReviewText.weekLabel(review), role: .eyebrow, monospacedDigits: true)
        if let headline = review.findings.first {
            if let figure = headline.figure {
                let shown = ReviewFigureText(figure)
                HeroNumber(value: figure.value, format: { _ in shown.number }, unit: shown.unit)
            }
            Statement(headline.title)
            Text(headline.detail, role: .bodyLarge)
                .fixedSize(horizontal: false, vertical: true)
                .padding(.bottom, GeneratedTokens.Spacing.xl)
        }
    }

    @ViewBuilder
    private var charts: some View {
        if review.loadWeeks.count >= Self.minimumPoints {
            TrendChart(
                "Training load by week",
                points: review.loadWeeks.map {
                    TrendPoint(label: TrainingFormat.dateText($0.weekStart), value: $0.load)
                }
            )
        }
        if review.readinessDays.count >= Self.minimumPoints {
            TrendChart(
                "Readiness by day",
                points: review.readinessDays.map {
                    TrendPoint(label: TrainingFormat.dateText($0.date), value: Double($0.score))
                },
                colorRole: .secondary
            )
        }
    }

    private var weekButtons: some View {
        ViewThatFits(in: .horizontal) {
            HStack(spacing: GeneratedTokens.Spacing.sm) { weekButtonPair }
            VStack(alignment: .leading, spacing: GeneratedTokens.Spacing.sm) { weekButtonPair }
        }
    }

    @ViewBuilder
    private var weekButtonPair: some View {
        if review.previousWeekStart != nil {
            Button("Week before", variant: .tonal, action: onPrevious)
        }
        if review.nextWeekStart != nil {
            Button("Week after", variant: .tonal, action: onNext)
        }
    }
}

/// A finding in one card: its figure in its energy, then the sentence.
private struct ReviewFindingCard: View {
    let finding: ReviewFinding

    @Environment(\.scheme) private var scheme

    var body: some View {
        Card {
            VStack(alignment: .leading, spacing: GeneratedTokens.Spacing.xs) {
                if let figure = finding.figure {
                    Text(
                        ReviewFigureText(figure).text,
                        role: .displayMedium,
                        colorRole: nil,
                        monospacedDigits: true,
                        lineLimit: 1,
                        minimumScaleFactor: 0.5
                    )
                    .foregroundStyle(scheme.accentColor(finding.area.energy))
                }
                Text(finding.title, role: .titleMedium)
                    .fixedSize(horizontal: false, vertical: true)
                Text(finding.detail, role: .bodyMedium, colorRole: .onSurfaceVariant)
                    .fixedSize(horizontal: false, vertical: true)
            }
            .frame(maxWidth: .infinity, alignment: .leading)
            .accessibilityElement(children: .combine)
        }
    }
}

/// What it means for the week after: one suggestion, solid in its energy like Today's refuel card.
private struct ReviewSuggestionCard: View {
    let suggestion: ReviewSuggestion
    let onAct: () -> Void

    @Environment(\.scheme) private var scheme

    private var energy: Energy {
        suggestion.action == .planMeals ? .fuel : .dusk
    }

    private var actionTitle: String {
        suggestion.action == .planMeals ? "Plan meals" : "Ask the coach"
    }

    private var ink: Color {
        scheme.onContainerColor(energy)
    }

    var body: some View {
        VStack(alignment: .leading, spacing: GeneratedTokens.Spacing.xs) {
            Text("Next", role: .eyebrow, colorRole: nil)
            Text(suggestion.title, role: .headlineMedium, colorRole: nil)
                .fixedSize(horizontal: false, vertical: true)
                .accessibilityAddTraits(.isHeader)
            Text(suggestion.detail, role: .bodyLarge, colorRole: nil)
                .fixedSize(horizontal: false, vertical: true)
            SwiftUI.Button(action: onAct) {
                Text(actionTitle, role: .labelLarge, colorRole: nil)
                    .foregroundStyle(scheme.containerColor(energy))
                    .padding(.horizontal, GeneratedTokens.Spacing.xl)
                    .frame(minHeight: 48)
                    .background(ink, in: ShapeScale.full.roundedRectangle)
            }
            .buttonStyle(PressedButtonStyle())
            .padding(.top, GeneratedTokens.Spacing.sm)
        }
        .foregroundStyle(ink)
        .padding(GeneratedTokens.Spacing.cardPadding)
        .frame(maxWidth: .infinity, alignment: .leading)
        .background(scheme.containerColor(energy), in: heroCardShape)
        .accessibilityElement(children: .contain)
    }
}

/// Two to a row, or one at the largest text sizes; an odd last one takes the row.
private struct ReviewTiles: View {
    let tiles: [ReviewTile]

    @Environment(\.dynamicTypeSize) private var dynamicTypeSize

    var body: some View {
        let columns = dynamicTypeSize.isAccessibilitySize ? 1 : 2
        VStack(spacing: GeneratedTokens.Spacing.sm) {
            // Rows by hand, not a lazy grid, which a rendered image cannot draw.
            ForEach(Array(stride(from: 0, to: tiles.count, by: columns)), id: \.self) { start in
                HStack(alignment: .top, spacing: GeneratedTokens.Spacing.sm) {
                    ForEach(tiles[start..<min(start + columns, tiles.count)]) { tile in
                        SignedTile(
                            tile.label,
                            value: tile.value,
                            detail: tile.detail,
                            energy: tile.area.energy,
                            accessibilityLabel: tile.spoken
                        )
                    }
                }
            }
        }
    }
}
