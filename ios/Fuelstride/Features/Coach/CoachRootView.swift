import SwiftUI

/// The Coach tab: conversations with the coach and its proposals.
struct CoachRootView: View {
    var body: some View {
        FeatureEmptyState(title: "Coach", systemImage: "bubble.left.and.bubble.right")
            .navigationTitle("Coach")
    }
}
