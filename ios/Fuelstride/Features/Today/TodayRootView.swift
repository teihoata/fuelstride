import SwiftUI

/// The Today tab: the day's training, recovery and food at a glance.
struct TodayRootView: View {
    let onOpenSettings: () -> Void

    var body: some View {
        FeatureEmptyState(title: "Today", systemImage: "sun.max")
            .navigationTitle("Today")
            .toolbar {
                ToolbarItem(placement: .topBarTrailing) {
                    Button(action: onOpenSettings) {
                        Image(systemName: "person.crop.circle")
                    }
                    .accessibilityLabel("Settings")
                }
            }
    }
}
