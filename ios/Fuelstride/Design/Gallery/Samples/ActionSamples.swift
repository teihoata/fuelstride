import FuelstrideDesign
import SwiftUI

struct ButtonSample: View {
    @State private var tapCount = 0

    var body: some View {
        VStack(alignment: .leading, spacing: GeneratedTokens.Spacing.sm) {
            Button("Filled", variant: .filled) { tapCount += 1 }
            Button("Tonal", variant: .tonal) { tapCount += 1 }
            Button("Outlined", variant: .outlined) { tapCount += 1 }
            Button("Text", variant: .text) { tapCount += 1 }
            Button("Disabled", variant: .filled) { tapCount += 1 }
                .disabled(true)
            Text("Tapped \(tapCount) times", role: .bodySmall, colorRole: .onSurfaceVariant)
        }
        .frame(maxWidth: .infinity, alignment: .leading)
    }
}

struct IconButtonSample: View {
    @State private var tapCount = 0

    var body: some View {
        VStack(alignment: .leading, spacing: GeneratedTokens.Spacing.sm) {
            HStack(spacing: GeneratedTokens.Spacing.md) {
                IconButton(.edit, accessibilityLabel: "Edit") { tapCount += 1 }
                IconButton(.add, accessibilityLabel: "Add", variant: .filled) { tapCount += 1 }
                IconButton(.delete, accessibilityLabel: "Delete", variant: .tonal) { tapCount += 1 }
            }
            Text("Tapped \(tapCount) times", role: .bodySmall, colorRole: .onSurfaceVariant)
        }
    }
}

struct FabSample: View {
    @State private var tapCount = 0

    var body: some View {
        VStack(alignment: .leading, spacing: GeneratedTokens.Spacing.sm) {
            HStack(spacing: GeneratedTokens.Spacing.md) {
                Fab(.add, accessibilityLabel: "Add workout") { tapCount += 1 }
                Fab(.add, accessibilityLabel: "Add workout", title: "Add workout") { tapCount += 1 }
            }
            Text("Tapped \(tapCount) times", role: .bodySmall, colorRole: .onSurfaceVariant)
        }
    }
}

struct ActionClusterSample: View {
    @State private var tapCount = 0

    var body: some View {
        VStack(alignment: .leading, spacing: GeneratedTokens.Spacing.sm) {
            ActionCluster {
                Button("Start", variant: .filled) { tapCount += 1 }
                IconButton(.edit, accessibilityLabel: "Edit plan") { tapCount += 1 }
                IconButton(.share, accessibilityLabel: "Share plan") { tapCount += 1 }
            }
            Text("Tapped \(tapCount) times", role: .bodySmall, colorRole: .onSurfaceVariant)
        }
    }
}

struct ChipSample: View {
    @State private var selected = "All"

    var body: some View {
        VStack(alignment: .leading, spacing: GeneratedTokens.Spacing.sm) {
            Chip("All", isSelected: selected == "All") { selected = "All" }
            Chip("Strength", systemImage: .workout, isSelected: selected == "Strength") {
                selected = "Strength"
            }
            Chip("Read only", systemImage: .info)
            ChipLabel("Face of a link")
            Text("Selected: \(selected)", role: .bodySmall, colorRole: .onSurfaceVariant)
        }
    }
}
