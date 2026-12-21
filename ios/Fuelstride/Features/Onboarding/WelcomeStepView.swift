import FuelstrideDesign
import FuelstrideKit
import SwiftUI

/// Welcome: what Fuelstride does in three short points.
struct WelcomeStepView: View {
    let model: WelcomeViewModel
    let onStart: () -> Void

    var body: some View {
        OnboardingStepScaffold(
            step: .welcome,
            title: "Welcome to Fuelstride",
            subtitle: "Training, food and groceries that fit your goal."
        ) {
            VStack(alignment: .leading, spacing: GeneratedTokens.Spacing.md) {
                ForEach(model.points, id: \.self) { point in
                    OnboardingPointRow(symbol: .check, text: point)
                }
            }
            Button("Get started", variant: .filled, fillsWidth: true, action: onStart)
        }
    }
}
