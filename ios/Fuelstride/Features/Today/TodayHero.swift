import FuelstrideDesign
import FuelstrideKit
import SwiftUI

/// The full-bleed cover at the top of Today: the date, readiness in the arc and the statement on
/// the day's energy field.
struct TodayHero: View {
    let content: TodayContent
    /// The height of the status bar area the field runs under.
    let topInset: CGFloat
    /// Draws the avatar in the hero for rendered images, which cannot draw a navigation bar.
    let inlineAvatar: Bool
    let pulse: Int
    let onOpenSettings: () -> Void

    @Environment(\.dynamicTypeSize) private var dynamicTypeSize

    var body: some View {
        VStack(alignment: .leading, spacing: GeneratedTokens.Spacing.md) {
            Text(content.eyebrowDate, role: .eyebrow, monospacedDigits: true)
                .fixedSize(horizontal: false, vertical: true)
                // Keeps the date clear of the avatar beside it.
                .padding(.trailing, 56)
                .frame(minHeight: 44)
            gaugeAndStats
            Statement(content.statement)
                .padding(.top, -GeneratedTokens.Spacing.xl)
        }
        // VoiceOver reads the cover as one sentence: date, readiness, statement.
        .accessibilityElement(children: .ignore)
        .accessibilityLabel(summary)
        .accessibilityAddTraits(.isHeader)
        .padding(.horizontal, GeneratedTokens.Spacing.screenGutter)
        .padding(.top, topInset)
        // Room for the tiles to overlap the bottom edge by 24.
        .padding(.bottom, GeneratedTokens.Spacing.xl + GeneratedTokens.Spacing.xl)
        .frame(maxWidth: .infinity, minHeight: 464, alignment: .topLeading)
        .onFieldContent()
        .background {
            EnergyField(content.heroEnergy, showsScrim: true, pulse: pulse)
        }
        .overlay(alignment: .topTrailing) {
            if inlineAvatar {
                AvatarButton(initials: content.initials, action: onOpenSettings)
                    .padding(.trailing, GeneratedTokens.Spacing.screenGutter)
                    .padding(.top, topInset)
            }
        }
    }

    /// The stats sit right-aligned beside the gauge, drop below it when there is no room, and are
    /// left out at the largest text sizes (the spoken summary still has them).
    @ViewBuilder
    private var gaugeAndStats: some View {
        if content.heroStats.isEmpty || dynamicTypeSize.isAccessibilitySize {
            gauge
        } else {
            ViewThatFits(in: .horizontal) {
                HStack(alignment: .top, spacing: GeneratedTokens.Spacing.sm) {
                    gauge
                    Spacer(minLength: 0)
                    VStack(alignment: .trailing, spacing: GeneratedTokens.Spacing.lg) {
                        ForEach(content.heroStats) { stat($0, alignment: .trailing) }
                    }
                    .padding(.top, GeneratedTokens.Spacing.xl)
                }
                stacked
            }
        }
    }

    private var stacked: some View {
        VStack(alignment: .leading, spacing: GeneratedTokens.Spacing.md) {
            gauge
            HStack(alignment: .top, spacing: GeneratedTokens.Spacing.xl) {
                ForEach(content.heroStats) { stat($0, alignment: .leading) }
            }
            // Clears the statement, which otherwise tucks into the gauge's open foot.
            .padding(.bottom, GeneratedTokens.Spacing.xl)
        }
    }

    private func stat(_ stat: TodayHeroStat, alignment: HorizontalAlignment) -> some View {
        VStack(alignment: alignment, spacing: 2) {
            Text(stat.title, role: .eyebrow)
            Text(stat.value, lineLimit: 1)
                .font(
                    DesignFont.font(for: .headlineSmall, step: dynamicTypeSize.typeSizeStep, monospacedDigits: true)
                        .weight(.heavy)
                        .width(.expanded)
                )
        }
        .fixedSize()
    }

    private var summary: String {
        var score: Int?
        if case .scored(let value, _) = content.readiness {
            score = value
        }
        return TodayRules.heroSummary(
            date: content.eyebrowDate,
            readiness: score,
            stats: content.heroStats.map { "\($0.title) \($0.value)" },
            statement: content.statement
        )
    }

    @ViewBuilder
    private var gauge: some View {
        switch content.readiness {
        case .scored(let score, _):
            ArcGauge(
                progress: Double(score) / 100,
                value: Double(score),
                label: "Readiness",
                onField: true
            )
        case .insufficientData:
            ArcGauge(
                progress: 0,
                value: 0,
                label: "Readiness",
                format: { _ in "–" },
                onField: true
            )
        }
    }
}
