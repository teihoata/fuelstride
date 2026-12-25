import FuelstrideDesign
import FuelstrideKit
import SwiftUI

/// On screens with a full-bleed hero the top bar shows no title, so the field reaches the top and
/// the bar gains its glass only as content scrolls under it.
struct HeroNavigationBar: ViewModifier {
    let isHero: Bool

    func body(content: Content) -> some View {
        if isHero {
            content
                .navigationBarTitleDisplayMode(.inline)
                .toolbar {
                    ToolbarItem(placement: .principal) {
                        Color.clear
                            .frame(width: 1, height: 1)
                            .accessibilityHidden(true)
                    }
                }
        } else {
            content
        }
    }
}

/// Skeletons in the shape of the hero, the day's card and the trends.
struct TrainLoadingView: View {
    var body: some View {
        Screen(.stride) {
            Skeleton(width: 180, height: 12, label: "Loading Train")
            Skeleton(width: 240, height: 40, shape: .sm, label: "Loading week title")
            Skeleton(width: 160, height: 40, shape: .sm, label: "Loading week title")
            HStack(alignment: .bottom, spacing: GeneratedTokens.Spacing.sm) {
                ForEach(Array([70, 110, 14, 60, 90, 130, 44].enumerated()), id: \.offset) { _, height in
                    Skeleton(height: CGFloat(height), shape: .xs, label: "Loading day")
                }
            }
            .frame(maxWidth: .infinity)
            .padding(.top, GeneratedTokens.Spacing.lg)
        } content: {
            HeroCard {
                VStack(alignment: .leading, spacing: GeneratedTokens.Spacing.md) {
                    Skeleton(width: 140, height: 12, label: "Loading session")
                    Skeleton(width: 220, height: 24, shape: .sm, label: "Loading workout title")
                    Skeleton(width: 130, height: 72, shape: .md, label: "Loading duration")
                    Skeleton(height: 14, label: "Loading workout detail")
                }
            }
            Card {
                VStack(alignment: .leading, spacing: GeneratedTokens.Spacing.sm) {
                    Skeleton(width: 110, height: 12, label: "Loading trends")
                    Skeleton(height: 140, shape: .md, label: "Loading trend chart")
                }
            }
        }
    }
}

struct TrainEmptyView: View {
    let onGenerate: (Proposal?) -> Void
    let onRetry: () -> Void

    var body: some View {
        Screen {
            EmptyState(
                title: "No training yet",
                message: "Generate a plan or sync a workout to see your training here.",
                systemImage: .train,
                actionTitle: "Generate a plan",
                shape: .chevron
            ) {
                onGenerate(nil)
            }
            GoalRow()
            Button("Refresh", variant: .tonal, fillsWidth: true) {
                onRetry()
            }
        }
    }
}

struct TrainErrorView: View {
    let error: LoadError
    let onRetry: () -> Void

    var body: some View {
        Screen {
            ErrorState(
                title: title,
                message: message,
                systemImage: .warning,
                retryTitle: "Try again"
            ) {
                onRetry()
            }
        }
    }

    private var title: String {
        switch error {
        case .offline: "You're offline"
        case .api: "Couldn't load Train"
        }
    }

    private var message: String {
        switch error {
        case .offline:
            "Connect to the internet and try again. Saved data will show when you reconnect."
        case .api(let apiError):
            apiError.message
        }
    }
}
