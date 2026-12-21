import Foundation
import FuelstrideDesign
import SwiftUI

struct ScreenContentSample: View {
    var body: some View {
        VStack(alignment: .leading, spacing: GeneratedTokens.Spacing.md) {
            Text("Screen", role: .headlineSmall)
            Text(
                "The base surface, screen gutters and a column of content.",
                role: .bodyMedium,
                colorRole: .onSurfaceVariant
            )
            Surface(level: .low) {
                Text("Content card", role: .bodyLarge)
            }
        }
    }
}

struct ScreenSample: View {
    var body: some View {
        Screen(scrolls: false) {
            ScreenContentSample()
        }
    }
}

struct ScreenPreview: View {
    let mode: PreviewMode

    var body: some View {
        Screen {
            ScreenContentSample()
        }
        .fuelstrideScheme(mode.scheme)
        .dynamicTypeSize(mode.dynamicTypeSize)
    }
}

struct GlassSurfaceSample: View {
    @Environment(\.scheme) private var scheme

    var body: some View {
        ZStack {
            HStack(spacing: 0) {
                Rectangle().fill(scheme.color(.primary))
                Rectangle().fill(scheme.color(.tertiaryContainer))
                Rectangle().fill(scheme.color(.secondary))
            }
            GlassSurface(shape: .md) {
                HStack(spacing: GeneratedTokens.Spacing.sm) {
                    Icon(.sparkles, accessibilityLabel: "Sparkles", size: 18, colorRole: .onSurface)
                    Text("Glass chrome", role: .titleMedium, colorRole: .onSurface)
                }
                .padding(GeneratedTokens.Spacing.cardPadding)
            }
            .accessibilityElement(children: .contain)
            .accessibilityLabel("Glass surface")
        }
        .frame(height: 140)
        .clipShape(ShapeScale.lg.roundedRectangle)
    }
}

struct SurfaceSample: View {
    var body: some View {
        VStack(alignment: .leading, spacing: GeneratedTokens.Spacing.sm) {
            ForEach(SurfaceLevel.allCases, id: \.rawValue) { level in
                Surface(level: level, shape: .md, padding: GeneratedTokens.Spacing.md) {
                    Text(level.rawValue.capitalized, role: .labelLarge, colorRole: .onSurface)
                }
            }
        }
    }
}

struct TextSample: View {
    var body: some View {
        VStack(alignment: .leading, spacing: GeneratedTokens.Spacing.sm) {
            Text("Fuelstride", role: .displaySmall)
            Text("Headline large", role: .headlineLarge)
            Text("Title medium", role: .titleMedium)
            Text("Body large explains what changed and why. It wraps instead of truncating.", role: .bodyLarge)
            Text("Body small", role: .bodySmall)
            Text("Label large", role: .labelLarge, colorRole: .primary)
            Text("Label small", role: .labelSmall, colorRole: .onSurfaceVariant)
        }
    }
}

struct IconSample: View {
    var body: some View {
        HStack(spacing: GeneratedTokens.Spacing.lg) {
            Icon(.heart, accessibilityLabel: "Heart rate", size: 24, colorRole: .primary)
            Icon(.sleep, accessibilityLabel: "Sleep", size: 24, colorRole: .secondary)
            Icon(.energy, accessibilityLabel: "Energy", size: 24, colorRole: .tertiary)
            Icon(.settings, accessibilityLabel: "Settings", size: 24, colorRole: .onSurfaceVariant)
        }
    }
}

struct DividerSample: View {
    var body: some View {
        VStack(alignment: .leading, spacing: GeneratedTokens.Spacing.sm) {
            Text("Workouts", role: .bodyLarge)
            Divider()
            Text("Meals", role: .bodyLarge)
        }
    }
}

struct SkeletonSample: View {
    var body: some View {
        VStack(alignment: .leading, spacing: GeneratedTokens.Spacing.sm) {
            Skeleton(width: 160, height: 20, label: "Loading title")
            Skeleton(height: 16, label: "Loading detail")
            Skeleton(height: 72, shape: .md, label: "Loading card")
        }
    }
}
