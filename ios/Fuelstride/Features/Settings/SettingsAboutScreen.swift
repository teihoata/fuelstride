import FuelstrideDesign
import SwiftUI

/// The About screen: version, licences, attributions and disclaimer.
struct SettingsAboutScreen: View {
    let content: SettingsAboutContent

    var body: some View {
        Screen {
            Card {
                VStack(alignment: .leading, spacing: GeneratedTokens.Spacing.xs) {
                    Text("Fuelstride", role: .titleLarge)
                    Text(content.versionText, role: .bodyMedium, colorRole: .onSurfaceVariant)
                    Text(
                        "Training and meal plans built from your own data, with New Zealand groceries.",
                        role: .bodyMedium
                    )
                }
            }
            entryCard(title: "Licences", entries: content.licences)
            entryCard(title: "Attributions", entries: content.attributions)
            Card {
                VStack(alignment: .leading, spacing: GeneratedTokens.Spacing.sm) {
                    Text("Disclaimer", role: .titleMedium)
                    Text(content.disclaimer, role: .bodyMedium)
                }
            }
        }
        .navigationTitle("About")
    }

    private func entryCard(title: String, entries: [SettingsAboutEntry]) -> some View {
        Card {
            VStack(alignment: .leading, spacing: GeneratedTokens.Spacing.md) {
                Text(title, role: .titleMedium)
                ForEach(entries) { entry in
                    VStack(alignment: .leading, spacing: GeneratedTokens.Spacing.xs) {
                        Text(entry.title, role: .titleSmall)
                        Text(entry.body, role: .bodyMedium, colorRole: .onSurfaceVariant)
                    }
                    .accessibilityElement(children: .combine)
                }
            }
        }
    }
}
