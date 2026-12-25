import FuelstrideDesign
import SwiftUI

/// A full-bleed hero on an energy field. It goes first in a `Screen`: it cancels the screen's
/// gutters so the field runs to the edges and under the top chrome, and its text is `onField`.
struct FieldHero<Content: View>: View {
    private let energy: Energy
    private let content: Content

    @Environment(\.scheme) private var scheme

    init(_ energy: Energy, @ViewBuilder content: () -> Content) {
        self.energy = energy
        self.content = content()
    }

    var body: some View {
        VStack(alignment: .leading, spacing: GeneratedTokens.Spacing.lg) {
            content
        }
        .padding(.horizontal, GeneratedTokens.Spacing.screenGutter)
        .padding(.top, GeneratedTokens.Spacing.md)
        .padding(.bottom, GeneratedTokens.Spacing.xl)
        .frame(maxWidth: .infinity, alignment: .leading)
        .onFieldContent()
        .foregroundStyle(Color(argb: GeneratedTokens.Fields.stride.onField))
        .background {
            ZStack(alignment: .top) {
                EnergyField(energy, showsScrim: true)
                // Starts in the deep colour, so it joins a top bar of that colour with no seam.
                LinearGradient(
                    colors: [scheme.fieldColors(energy)[0], scheme.fieldColors(energy)[0].opacity(0)],
                    startPoint: .top,
                    endPoint: .bottom
                )
                .frame(height: GeneratedTokens.Spacing.xxl)
            }
            .accessibilityHidden(true)
        }
        .padding(.horizontal, -GeneratedTokens.Spacing.screenGutter)
        .padding(.top, -GeneratedTokens.Spacing.screenGutter)
    }
}

private struct FieldTopBarModifier: ViewModifier {
    let energy: Energy
    let isOn: Bool

    @Environment(\.scheme) private var scheme

    func body(content: Content) -> some View {
        content
            // Keep the inline title in every state: switching between automatic and inline left the
            // bar with a large title's height, hiding the hero's retailer chips under a coloured slab.
            .navigationBarTitleDisplayMode(.inline)
            .toolbarBackground(scheme.fieldColors(energy)[0], for: .navigationBar)
            .toolbarBackground(isOn ? Visibility.visible : Visibility.automatic, for: .navigationBar)
            .toolbarColorScheme(isOn ? ColorScheme.dark : nil, for: .navigationBar)
    }
}

extension View {
    /// Colours the navigation bar in a hero field's deep colour, with white title and status bar,
    /// so a full-bleed hero reads as one surface and stays legible once content scrolls under it.
    func fieldTopBar(_ energy: Energy, isOn: Bool = true) -> some View {
        modifier(FieldTopBarModifier(energy: energy, isOn: isOn))
    }
}
