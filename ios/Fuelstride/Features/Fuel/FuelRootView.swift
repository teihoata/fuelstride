import SwiftUI

/// The Fuel tab: nutrition targets and the meal plan.
struct FuelRootView: View {
    var body: some View {
        FeatureEmptyState(title: "Fuel", systemImage: "fork.knife")
            .navigationTitle("Fuel")
    }
}
