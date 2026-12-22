import FuelstrideDesign
import FuelstrideKit
import SwiftUI

/// The skeleton in the shape of the real Today: hero, tiles and the breakdown.
struct TodayLoadingView: View {
    let topInset: CGFloat

    var body: some View {
        VStack(alignment: .leading, spacing: 0) {
            VStack(alignment: .leading, spacing: GeneratedTokens.Spacing.lg) {
                Skeleton(width: 190, height: 14, label: "Loading Today")
                    .frame(minHeight: 44)
                Circle()
                    .trim(from: 0, to: 0.75)
                    .stroke(
                        Color(argb: GeneratedTokens.Fields.stride.onField).opacity(0.28),
                        style: StrokeStyle(lineWidth: 16, lineCap: .round)
                    )
                    .rotationEffect(.degrees(135))
                    .frame(width: 224, height: 224)
                    .padding(8)
                    .accessibilityHidden(true)
                Skeleton(width: 260, height: 34, shape: .sm, label: "Loading headline")
                Skeleton(width: 200, height: 34, shape: .sm, label: "Loading headline")
            }
            .padding(.horizontal, GeneratedTokens.Spacing.screenGutter)
            .padding(.top, topInset)
            .padding(.bottom, 48)
            .frame(maxWidth: .infinity, minHeight: 464, alignment: .topLeading)
            .background { EnergyField(.stride, showsScrim: true, staticFrame: true) }
            HStack(spacing: GeneratedTokens.Spacing.md) {
                ForEach(0..<3, id: \.self) { _ in
                    Skeleton(width: 160, height: 190, shape: .lg, label: "Loading tile")
                }
            }
            .padding(.horizontal, GeneratedTokens.Spacing.screenGutter)
            .frame(minWidth: 0, maxWidth: .infinity, alignment: .leading)
            .clipped()
            .padding(.top, -GeneratedTokens.Spacing.xl)
            HStack(spacing: 10) {
                ForEach(0..<4, id: \.self) { _ in
                    Skeleton(height: 88, shape: .lg, label: "Loading readiness")
                }
            }
            .padding(GeneratedTokens.Spacing.screenGutter)
        }
    }
}

/// The empty and error states: the avatar stays, so Settings is always within reach.
struct TodayNoticeView<Notice: View>: View {
    let topInset: CGFloat
    let inlineAvatar: Bool
    let onOpenSettings: () -> Void
    @ViewBuilder let notice: Notice

    var body: some View {
        VStack(spacing: GeneratedTokens.Spacing.md) {
            if inlineAvatar {
                HStack {
                    Spacer()
                    AvatarButton(initials: nil, action: onOpenSettings)
                }
            }
            notice
        }
        .padding(.horizontal, GeneratedTokens.Spacing.screenGutter)
        .padding(.top, topInset + GeneratedTokens.Spacing.xl)
        .frame(maxWidth: .infinity)
    }
}

struct TodayEmptyView: View {
    let onRetry: () -> Void

    var body: some View {
        EmptyState(
            title: "Nothing to show for today yet",
            message: "Connect a source or generate a plan in Train, then check back.",
            systemImage: .today,
            actionTitle: "Refresh"
        ) {
            onRetry()
        }
    }
}

struct TodayErrorView: View {
    let error: LoadError
    let onRetry: () -> Void

    var body: some View {
        ErrorState(
            title: title,
            message: message,
            systemImage: .warning,
            retryTitle: "Try again"
        ) {
            onRetry()
        }
    }

    private var title: String {
        switch error {
        case .offline: "You're offline"
        case .api: "Couldn't load Today"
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
