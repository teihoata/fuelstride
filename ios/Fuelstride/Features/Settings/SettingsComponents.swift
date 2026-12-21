import FuelstrideDesign
import FuelstrideKit
import SwiftUI

/// The loading state shared by the Settings screens.
struct SettingsLoadingSection: View {
    let title: String

    var body: some View {
        Screen {
            Text(title, role: .headlineSmall)
                .accessibilityAddTraits(.isHeader)
            ForEach(0..<3, id: \.self) { index in
                Skeleton(height: 72, shape: .lg, label: "Loading \(title) \(index + 1)")
            }
        }
    }
}

/// The error state shared by the Settings screens.
struct SettingsErrorState: View {
    let title: String
    let error: SettingsError
    let onRetry: () -> Void

    var body: some View {
        Screen {
            ErrorState(
                title: error == .offline ? "You're offline" : title,
                message: error.message,
                systemImage: error == .offline ? .warning : .error,
                retryTitle: "Try again"
            ) {
                onRetry()
            }
        }
    }
}

/// Shows a transient Settings message as a banner.
struct SettingsNoticeBanner: View {
    let notice: SettingsNotice
    let onDismiss: () -> Void

    var body: some View {
        Banner(
            notice.title,
            message: notice.message,
            kind: notice.kind.noticeKind,
            actionTitle: "Dismiss",
            action: onDismiss
        )
    }
}

/// A progress spinner with a plain label while work is in flight.
struct SettingsProgressRow: View {
    let message: String

    @Environment(\.scheme) private var scheme

    var body: some View {
        HStack(spacing: GeneratedTokens.Spacing.sm) {
            ProgressView()
                .tint(scheme.color(.primary))
                .accessibilityHidden(true)
            Text(message, role: .bodyMedium, colorRole: .onSurfaceVariant)
        }
        .frame(minHeight: 44)
        .accessibilityElement(children: .combine)
        .accessibilityLabel(message)
    }
}

/// A label and value row inside a Settings card.
struct SettingsValueRow: View {
    let label: String
    let value: String

    var body: some View {
        HStack(alignment: .firstTextBaseline, spacing: GeneratedTokens.Spacing.sm) {
            Text(label, role: .bodyMedium, colorRole: .onSurfaceVariant)
            Spacer(minLength: GeneratedTokens.Spacing.sm)
            Text(value, role: .bodyLarge)
                .multilineTextAlignment(.trailing)
        }
        .frame(minHeight: 32)
        .accessibilityElement(children: .combine)
        .accessibilityLabel("\(label): \(value)")
    }
}

/// A destructive button label in the error role.
struct SettingsDestructiveLabel: View {
    let title: String

    var body: some View {
        Text(title, role: .labelLarge, colorRole: .error)
    }
}
