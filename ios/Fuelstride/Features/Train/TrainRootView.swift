import SwiftUI

/// The Train tab: the training plan and completed workouts.
struct TrainRootView: View {
    var body: some View {
        FeatureEmptyState(title: "Train", systemImage: "figure.run")
            .navigationTitle("Train")
    }
}
