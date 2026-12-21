import FuelstrideDesign
import SwiftUI

/// A warning banner shown when a screen is showing saved data.
struct FuelStaleBanner: View {
    var body: some View {
        Banner(
            "Showing saved data",
            message: "You're offline or the latest update failed. This is the last saved version.",
            kind: .warning
        )
    }
}

/// The shared error state for a Fuel screen.
struct FuelErrorView: View {
    let error: FuelScreenError
    let onRetry: () -> Void

    var body: some View {
        ErrorState(
            title: error.title,
            message: error.message,
            systemImage: .warning,
            onRetry: onRetry
        )
    }
}

/// A titled section header for a Fuel screen.
struct FuelSectionHeader: View {
    let title: String

    var body: some View {
        Text(title, role: .titleLarge)
            .accessibilityAddTraits(.isHeader)
    }
}

/// A skeleton placeholder for a Fuel screen while it loads.
struct FuelLoadingSection: View {
    let label: String

    var body: some View {
        VStack(alignment: .leading, spacing: GeneratedTokens.Spacing.md) {
            Skeleton(width: 160, height: 28)
            Skeleton(height: 88, shape: .lg)
            Skeleton(height: 140, shape: .lg)
        }
        .frame(maxWidth: .infinity, alignment: .leading)
        .accessibilityElement(children: .ignore)
        .accessibilityLabel(label)
    }
}

/// A card row that pairs a label with a value, used in summaries and reviews.
struct FuelSummaryRow: View {
    let label: String
    let value: String
    var showsDivider = true

    @Environment(\.scheme) private var scheme

    var body: some View {
        VStack(spacing: 0) {
            HStack(alignment: .firstTextBaseline, spacing: GeneratedTokens.Spacing.md) {
                Text(label, role: .bodyMedium, colorRole: .onSurfaceVariant)
                Spacer(minLength: GeneratedTokens.Spacing.sm)
                Text(value, role: .bodyMedium, colorRole: .onSurface)
                    .multilineTextAlignment(.trailing)
            }
            .padding(.horizontal, GeneratedTokens.Spacing.cardPadding)
            .padding(.vertical, GeneratedTokens.Spacing.md)
            .frame(minHeight: 44)
            if showsDivider {
                Divider()
                    .padding(.leading, GeneratedTokens.Spacing.cardPadding)
            }
        }
        .foregroundStyle(scheme.color(.onSurface))
        .accessibilityElement(children: .combine)
    }
}
