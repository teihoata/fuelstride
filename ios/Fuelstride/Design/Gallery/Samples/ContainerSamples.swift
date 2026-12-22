import FuelstrideDesign
import SwiftUI

struct CardSample: View {
    var body: some View {
        Card {
            VStack(alignment: .leading, spacing: GeneratedTokens.Spacing.sm) {
                Text("Readiness", role: .titleMedium)
                Text("72", role: .headlineLarge, monospacedDigits: true)
                Text("Sleep and heart-rate variability are steady.", role: .bodyMedium, colorRole: .onSurfaceVariant)
            }
        }
    }
}

struct ListGroupSample: View {
    @State private var selectedRow = ""

    var body: some View {
        let openAppearance: (() -> Void)? = { selectedRow = "Appearance" }
        let openConnections: (() -> Void)? = { selectedRow = "Connections" }
        return VStack(alignment: .leading, spacing: GeneratedTokens.Spacing.sm) {
            ListGroup {
                ListRow(
                    "Appearance",
                    subtitle: "Seed and light or dark",
                    systemImage: .appearance,
                    showsChevron: true,
                    action: openAppearance
                ) {
                    EmptyView()
                }
                ListRow(
                    "Connections",
                    systemImage: .connections,
                    showsDivider: false,
                    action: openConnections
                ) {
                    EmptyView()
                }
            }
            if !selectedRow.isEmpty {
                Text("Opened \(selectedRow)", role: .bodySmall, colorRole: .onSurfaceVariant)
            }
        }
    }
}

struct ListRowSample: View {
    var body: some View {
        ListGroup {
            ListRow(
                "Last sync",
                subtitle: "From Apple Health",
                systemImage: .refresh,
                showsDivider: false
            ) {
                Text("21/12/2026", role: .labelMedium, colorRole: .onSurfaceVariant, monospacedDigits: true)
            }
        }
    }
}

struct SheetSample: View {
    var body: some View {
        let close: (() -> Void)? = {}
        return Sheet("Meal details", onClose: close) {
            Card {
                VStack(alignment: .leading, spacing: GeneratedTokens.Spacing.sm) {
                    Text("Porridge with berries", role: .titleMedium)
                    Text("Oats, milk, banana and mixed berries.", role: .bodyMedium, colorRole: .onSurfaceVariant)
                    Text("Serves 1 · 18 minutes", role: .labelMedium, colorRole: .onSurfaceVariant)
                }
            }
        }
        .frame(height: 340)
        .clipShape(ShapeScale.lg.roundedRectangle)
    }
}

struct BannerSample: View {
    var body: some View {
        VStack(alignment: .leading, spacing: GeneratedTokens.Spacing.sm) {
            Banner(
                "Plan ready to review",
                message: "A new week is waiting for your approval.",
                kind: .info,
                actionTitle: "Review"
            ) {}
            Banner("Workout saved", kind: .success)
            Banner("No sleep data for last night", kind: .warning)
            Banner(
                "Couldn't sync with Apple Health",
                message: "Check the connection and try again.",
                kind: .error,
                actionTitle: "Retry"
            ) {}
        }
    }
}

struct ToastSample: View {
    @State private var isVisible = true

    var body: some View {
        if isVisible {
            Toast("Grocery list saved", kind: .success) {
                isVisible = false
            }
        } else {
            Button("Show toast again", variant: .tonal) { isVisible = true }
        }
    }
}

struct EmptyStateSample: View {
    @State private var requested = false

    var body: some View {
        VStack(spacing: GeneratedTokens.Spacing.md) {
            EmptyState(
                title: "No workouts yet",
                message: "Workouts from Apple Health or an import will appear here.",
                systemImage: .workout,
                actionTitle: "Import a file"
            ) {
                requested = true
            }
            if requested {
                Text("Import requested", role: .bodySmall, colorRole: .onSurfaceVariant)
            }
            EmptyState(
                title: "Rest day",
                message: "Nothing planned today. Recover well.",
                systemImage: .sleep,
                shape: .chevron
            )
            .energy(.dusk)
        }
    }
}

struct ErrorStateSample: View {
    @State private var retried = false

    var body: some View {
        VStack(spacing: GeneratedTokens.Spacing.md) {
            ErrorState(
                title: "Couldn't load your plan",
                message: "Check your connection and try again."
            ) {
                retried = true
            }
            if retried {
                Text("Retry requested", role: .bodySmall, colorRole: .onSurfaceVariant)
            }
            ErrorState(
                title: "Couldn't reach the shop",
                message: "Check your connection and try again.",
                shape: .chevron
            ) {}
            .energy(.fuel)
        }
    }
}
