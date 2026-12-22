import FuelstrideDesign
import FuelstrideKit
import SwiftUI

/// A filled button in one of the three energies, using that energy's container colour and its
/// on-container text (design language v2 §1.1). The default filled Button is Stride, so Dusk and
/// Fuel screens use this for their filled actions.
struct EnergyFilledButton: View {
    let title: String
    let energy: Energy
    let action: () -> Void

    @Environment(\.scheme) private var scheme

    init(title: String, energy: Energy, action: @escaping () -> Void) {
        self.title = title
        self.energy = energy
        self.action = action
    }

    var body: some View {
        SwiftUI.Button(action: action) {
            Text(title, role: .labelLarge, colorRole: energy.role.onContainer)
                .padding(.horizontal, GeneratedTokens.Spacing.xl)
                .padding(.vertical, GeneratedTokens.Spacing.sm)
                .frame(minWidth: 44, minHeight: 44)
                .frame(maxWidth: .infinity)
                .background(scheme.containerColor(energy), in: ShapeScale.full.roundedRectangle)
                .contentShape(ShapeScale.full.roundedRectangle)
        }
        .buttonStyle(PressedButtonStyle())
    }
}

/// A text button in one of the three energies, used for secondary actions beside an energy-filled
/// action on Dusk and Fuel screens.
struct EnergyTextButton: View {
    let title: String
    let energy: Energy
    let action: () -> Void

    @Environment(\.scheme) private var scheme

    init(title: String, energy: Energy, action: @escaping () -> Void) {
        self.title = title
        self.energy = energy
        self.action = action
    }

    var body: some View {
        SwiftUI.Button(action: action) {
            Text(title, role: .labelLarge, colorRole: energy.role.accent)
                .padding(.horizontal, GeneratedTokens.Spacing.sm)
                .frame(minWidth: 44, minHeight: 44)
                .frame(maxWidth: .infinity)
                .contentShape(Rectangle())
        }
        .buttonStyle(PressedButtonStyle())
    }
}
