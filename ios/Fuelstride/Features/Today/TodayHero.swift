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
            if content.refuel == nil {
                gaugeAndStats
            } else {
                statsRow
            }
            Statement(content.statement)
                .padding(.top, content.refuel == nil ? -GeneratedTokens.Spacing.xl : 0)
        }
        // VoiceOver reads the cover as one sentence: date, readiness, statement.
        .accessibilityElement(children: .ignore)
        .accessibilityLabel(summary)
        .accessibilityAddTraits(.isHeader)
        .padding(.horizontal, GeneratedTokens.Spacing.screenGutter)
        .padding(.top, topInset)
        // Room for the tiles to overlap the bottom edge by 24.
        .padding(.bottom, GeneratedTokens.Spacing.xl + GeneratedTokens.Spacing.xl)
        .frame(maxWidth: .infinity, minHeight: content.refuel == nil ? 464 : nil, alignment: .topLeading)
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

    /// Readiness with sleep and HRV in one row: the hero's smaller form above the refuel card.
    @ViewBuilder
    private var statsRow: some View {
        if !dynamicTypeSize.isAccessibilitySize {
            HStack(alignment: .top, spacing: GeneratedTokens.Spacing.xl) {
                if case .scored(let score, _) = content.readiness {
                    stat(TodayHeroStat(title: "Readiness", value: "\(score)", spoken: ""), alignment: .leading)
                }
                ForEach(content.heroStats) { stat($0, alignment: .leading) }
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
            stats: content.heroStats.map(\.spoken),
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
