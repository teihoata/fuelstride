import SwiftUI

/// The Shop tab: grocery lists, prices and the pantry.
struct ShopRootView: View {
    var body: some View {
        FeatureEmptyState(title: "Shop", systemImage: "cart")
            .navigationTitle("Shop")
    }
}
