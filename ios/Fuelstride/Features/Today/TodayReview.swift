import FuelstrideDesign
import FuelstrideKit
import SwiftUI

extension TodayViewModel {
    /// Last week's review until it is opened on this phone.
    var reviewCard: ReviewCard? {
        let monday = TrainingFormat.weekStart(of: TrainingFormat.todayLocalDate(now: now()))
        return ReviewCard(
            review: weeklyReview,
            openedWeek: reviewMarks.openedWeek(),
            lastWeekStart: TrainingFormat.addDays(-7, to: monday)
        )
    }

    /// Like the refuel card, this never holds back or fails the screen.
    func consumeReview(_ stream: AsyncStream<Loadable<WeeklyReview>>) async {
        for await update in stream {
            switch update {
            case .content(let review, _):
                weeklyReview = review
            case .error(let error) where error.isNotFound:
                weeklyReview = nil
            case .loading, .empty, .error, .refreshFailed:
                continue
            }
            recomputeState()
        }
    }
}

/// Last week in one headline, with the way to the rest of it.
struct TodayReviewCard: View {
    let card: ReviewCard
    let onOpen: () -> Void

    @Environment(\.scheme) private var scheme

    var body: some View {
        Card {
            VStack(alignment: .leading, spacing: GeneratedTokens.Spacing.xs) {
                Text(card.eyebrow, role: .eyebrow, colorRole: nil, monospacedDigits: true)
                    .foregroundStyle(scheme.accentColor(card.area.energy))
                Text(card.headline, role: .headlineSmall)
                    .fixedSize(horizontal: false, vertical: true)
                Text(card.detail, role: .bodyMedium, colorRole: .onSurfaceVariant)
                    .fixedSize(horizontal: false, vertical: true)
                Button("See your week", variant: .tonal, action: onOpen)
                    .padding(.top, GeneratedTokens.Spacing.sm)
            }
            .frame(maxWidth: .infinity, alignment: .leading)
        }
        .accessibilityIdentifier("today-review")
    }
}
