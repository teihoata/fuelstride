import SwiftUI

/// Settings, opened from the avatar in the Today header.
struct SettingsRootView: View {
    @Environment(\.dismiss) private var dismiss

    var body: some View {
        FeatureEmptyState(title: "Settings", systemImage: "gearshape")
            .navigationTitle("Settings")
            .toolbar {
                ToolbarItem(placement: .topBarTrailing) {
                    Button("Done") { dismiss() }
                }
            }
    }
}
