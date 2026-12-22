import FuelstrideDesign
import SwiftUI

/// A small tile with a signed number in the energy it belongs to, used four across on Today.
struct SignedTile: View {
    private let eyebrow: String
    private let value: String
    private let detail: String
    private let energy: Energy
    private let spokenLabel: String

    @Environment(\.scheme) private var scheme
    @Environment(\.dynamicTypeSize) private var dynamicTypeSize

    init(_ eyebrow: String, value: String, detail: String, energy: Energy, accessibilityLabel: String) {
        self.eyebrow = eyebrow
        self.value = value
        self.detail = detail
        self.energy = energy
        self.spokenLabel = accessibilityLabel
    }

    var body: some View {
        VStack(alignment: .leading, spacing: GeneratedTokens.Spacing.xs) {
            Text(eyebrow, role: .eyebrow, colorRole: .onSurfaceVariant, lineLimit: 1, minimumScaleFactor: 0.6)
            Text(value, colorRole: nil, lineLimit: 1, minimumScaleFactor: 0.5)
                .font(valueFont)
                .foregroundStyle(scheme.accentColor(energy))
            Text(
                detail,
                role: .labelSmall,
                colorRole: .onSurfaceVariant,
                monospacedDigits: true,
                lineLimit: 1,
                minimumScaleFactor: 0.6
            )
        }
        .padding(.horizontal, 10)
        .padding(.vertical, GeneratedTokens.Spacing.md)
        .frame(maxWidth: .infinity, alignment: .leading)
        .background(scheme.color(.surfaceContainer), in: ShapeScale.lg.roundedRectangle)
        .accessibilityElement(children: .ignore)
        .accessibilityLabel(spokenLabel)
    }

    private var valueFont: Font {
        DesignFont.font(for: .headlineSmall, step: dynamicTypeSize.typeSizeStep, monospacedDigits: true)
            .weight(.heavy)
            .width(.expanded)
    }
}
