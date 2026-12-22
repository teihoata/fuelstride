import FuelstrideDesign
import FuelstrideKit
import SwiftUI

/// The loading state shared by the Settings screens.
struct SettingsLoadingSection: View {
    let title: String

    var body: some View {
        Screen {
            ForEach(0..<3, id: \.self) { index in
                Skeleton(width: 96, height: 14, label: "Loading \(title)")
                Skeleton(height: 144, shape: .lg, label: "Loading \(title) \(index + 1)")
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

extension View {
    /// Shows a transient Settings message, or a failed action, as a glass toast.
    func settingsToast(
        notice: SettingsNotice?,
        onDismissNotice: @escaping () -> Void,
        fallback: String? = nil
    ) -> some View {
        let message = notice.map { [$0.title, $0.message].compactMap { $0 }.joined(separator: ". ") }
        return toast(
            message ?? fallback,
            kind: notice?.kind.noticeKind ?? .warning,
            onDismiss: notice == nil ? nil : onDismissNotice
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
