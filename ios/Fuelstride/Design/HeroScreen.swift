import FuelstrideDesign
import SwiftUI

/// A scrolling screen topped by a full-bleed energy field that runs under the status bar and the
/// top chrome. Text in the hero uses `onField`.
struct HeroScreen<Hero: View, Content: View>: View {
    private let energy: Energy
    private let pulse: Int
    private let hero: Hero
    private let content: Content

    @Environment(\.scheme) private var scheme
    @Environment(\.isDesignFrozen) private var isFrozen

    init(
        _ energy: Energy,
        pulse: Int = 0,
        @ViewBuilder hero: () -> Hero,
        @ViewBuilder content: () -> Content
    ) {
        self.energy = energy
        self.pulse = pulse
        self.hero = hero()
        self.content = content()
    }

    var body: some View {
        Group {
            // Rendered images cannot draw a scroll view and have no safe area of their own.
            if isFrozen {
                // At its own height, so nothing is squeezed to fit the image.
                column(topInset: 54)
                    .fixedSize(horizontal: false, vertical: true)
                    // Both bounds, so the screen keeps the image's height and overlays stay on it.
                    .frame(minHeight: 0, maxHeight: .infinity, alignment: .top)
            } else {
                GeometryReader { geometry in
                    ScrollView {
                        column(topInset: geometry.safeAreaInsets.top)
                    }
                    .ignoresSafeArea(edges: .top)
                }
            }
        }
        .background(scheme.color(.surface).ignoresSafeArea())
        .foregroundStyle(scheme.color(.onSurface))
        .energy(energy)
    }

    private func column(topInset: CGFloat) -> some View {
        VStack(alignment: .leading, spacing: 0) {
            VStack(alignment: .leading, spacing: GeneratedTokens.Spacing.md) {
                hero
            }
            .onFieldContent()
            .padding(.horizontal, GeneratedTokens.Spacing.screenGutter)
            .padding(.top, topInset + GeneratedTokens.Spacing.sm)
            .frame(maxWidth: .infinity, alignment: .leading)
            .background { EnergyField(energy, showsScrim: true, pulse: pulse) }
            VStack(alignment: .leading, spacing: GeneratedTokens.Spacing.md) {
                content
            }
            .padding(GeneratedTokens.Spacing.screenGutter)
            .frame(maxWidth: .infinity, alignment: .leading)
        }
    }
}
