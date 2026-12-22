import FuelstrideDesign
import FuelstrideKit
import SwiftUI

/// The week's headline with its load skyline standing on the hero's bottom edge, when there is a
/// plan.
struct TrainHero: View {
    let content: TrainContent
    let onSelect: (String) -> Void

    var body: some View {
        VStack(alignment: .leading, spacing: GeneratedTokens.Spacing.sm) {
            VStack(alignment: .leading, spacing: GeneratedTokens.Spacing.sm) {
                Text(content.heroEyebrow, role: .eyebrow)
                    .fixedSize(horizontal: false, vertical: true)
                    .accessibilitySortPriority(HeroReadingOrder.eyebrow)
                Statement(content.heroStatement)
                    .accessibilityLabel(HeroReadingOrder.summary(
                        eyebrow: "",
                        statement: content.heroStatement,
                        days: content.hasPlan ? content.skyline : []
                    ))
                    .accessibilitySortPriority(HeroReadingOrder.headline)
            }
            // Without a plan seven rest dots would read as a week of rest, so only the statement shows.
            if content.hasPlan {
                LoadSkyline(
                    days: content.skyline.map(loadDay),
                    selectedID: content.selectedDate,
                    onSelect: onSelect
                )
                .padding(.top, GeneratedTokens.Spacing.lg)
                .accessibilitySortPriority(HeroReadingOrder.chart)
            } else {
                Color.clear
                    .frame(height: GeneratedTokens.Spacing.xl)
                    .accessibilityHidden(true)
            }
        }
        .accessibilityElement(children: .contain)
    }

    private func loadDay(_ day: SkylineDay) -> LoadDay {
        LoadDay(
            id: day.date,
            label: day.letter,
            load: day.load,
            isToday: day.isToday,
            isRest: day.isRest,
            isFuture: day.isFuture,
            spokenLabel: day.spokenLabel
        )
    }
}
