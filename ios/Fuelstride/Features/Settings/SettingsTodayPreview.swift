import FuelstrideDesign
import SwiftUI

/// A small picture of Today in the current scheme and seed: the hero field and the three tiles.
/// It is read by VoiceOver as one description; the numbers in it are only an illustration.
struct SettingsTodayPreview: View {
    static let summary = "Preview of Today in your colours"

    @Environment(\.scheme) private var scheme

    var body: some View {
        VStack(spacing: 0) {
            HStack(spacing: GeneratedTokens.Spacing.md) {
                gauge
                Text(Statements.day(.easy), role: .titleMedium)
                    .fixedSize(horizontal: false, vertical: true)
            }
            .frame(maxWidth: .infinity)
            .padding(GeneratedTokens.Spacing.md)
            .onFieldContent()
            .background { EnergyField(.stride, showsScrim: true, staticFrame: true) }
            HStack(spacing: GeneratedTokens.Spacing.sm) {
                tile(.stride)
                tile(.fuel)
                tile(.dusk)
            }
            .padding(GeneratedTokens.Spacing.sm)
        }
        .background(scheme.color(.surface))
        .clipShape(ShapeScale.lg.roundedRectangle)
        // The illustration stays a picture: its text does not grow with the person's text size.
        .dynamicTypeSize(.large)
        .accessibilityElement(children: .ignore)
        .accessibilityLabel(Self.summary)
    }

    private var gauge: some View {
        ZStack {
            arc(1).opacity(0.3)
            arc(0.78)
            Circle()
                .fill(scheme.containerColor(.stride))
                .frame(width: 24, height: 24)
        }
        .frame(width: 64, height: 64)
    }

    private func arc(_ progress: Double) -> some View {
        Circle()
            .trim(from: 0, to: 0.75 * progress)
            .stroke(Color.white, style: StrokeStyle(lineWidth: 7, lineCap: .round))
            .rotationEffect(.degrees(135))
    }

    private func tile(_ energy: Energy) -> some View {
        ShapeScale.md.roundedRectangle
            .fill(scheme.containerColor(energy))
            .frame(height: 36)
    }
}
