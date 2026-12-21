import FuelstrideDesign
import SwiftUI

/// The empty state a feature shows until it lands.
struct FeatureEmptyState: View {
    let title: String
    let systemImage: String
    var message = "This feature is being built."

    var body: some View {
        ContentUnavailableView {
            Label(title, systemImage: systemImage)
        } description: {
            Text(message)
        }
        .padding(Spacing.points(4))
    }
}
