import FuelstrideDesign
import FuelstrideKit
import SwiftUI

/// The Appearance screen: live theme choice, seed colour and energy units.
@MainActor
struct SettingsAppearanceScreen: View {
    @State private var model: SettingsAppearanceViewModel

    init(model: SettingsAppearanceViewModel) {
        _model = State(initialValue: model)
    }

    var body: some View {
        Group {
            switch model.state {
            case .loading:
                SettingsLoadingSection(title: "Appearance")
            case .empty:
                Screen {
                    EmptyState(
                        title: "Nothing to set up",
                        message: "Appearance settings are available whenever you're signed in.",
                        systemImage: .appearance,
                        actionTitle: "Try again"
                    ) {
                        Task { await model.load() }
                    }
                }
            case .error(let error):
                SettingsErrorState(title: "Couldn't load appearance settings", error: error) {
                    Task { await model.load() }
                }
            case .content(let content, let isStale):
                contentScreen(content, isStale: isStale)
            }
        }
        .navigationTitle("Appearance")
        .task { await model.loadIfNeeded() }
    }

    private func contentScreen(
        _ content: SettingsAppearanceContent,
        isStale: Bool
    ) -> some View {
        Screen {
            if isStale {
                Banner(
                    "Showing saved settings",
                    message: "Connect to the internet to refresh them.",
                    kind: .warning
                )
            }
            if let notice = model.notice {
                SettingsNoticeBanner(notice: notice) {
                    model.dismissNotice()
                }
            }
            if let error = model.actionError {
                Banner(
                    "Couldn't save that",
                    message: error.message,
                    kind: .error
                )
            }
            Card {
                VStack(alignment: .leading, spacing: GeneratedTokens.Spacing.sm) {
                    Text("Appearance", role: .titleMedium)
                    SegmentedControl(
                        options: Appearance.allCases,
                        selection: Binding(
                            get: { model.appearance },
                            set: { model.setAppearance($0) }
                        ),
                        accessibilityLabel: "Appearance",
                        title: SettingsLabels.appearance
                    )
                    Text(
                        "System follows your iPhone's light or dark setting. Changes apply straight away.",
                        role: .bodySmall,
                        colorRole: .onSurfaceVariant
                    )
                }
            }
            Card {
                VStack(alignment: .leading, spacing: GeneratedTokens.Spacing.sm) {
                    Text("Colour", role: .titleMedium)
                    Text(
                        "Choose the accent colour for buttons, highlights and charts.",
                        role: .bodySmall,
                        colorRole: .onSurfaceVariant
                    )
                    LazyVGrid(
                        columns: [GridItem(.adaptive(minimum: 132), spacing: GeneratedTokens.Spacing.sm)],
                        alignment: .leading,
                        spacing: GeneratedTokens.Spacing.sm
                    ) {
                        ForEach(GeneratedTokens.Seed.allCases, id: \.self) { seed in
                            Chip(
                                SettingsLabels.seed(seed),
                                isSelected: model.seed == seed
                            ) {
                                model.setSeed(seed)
                            }
                        }
                    }
                }
            }
            Card {
                VStack(alignment: .leading, spacing: GeneratedTokens.Spacing.sm) {
                    Text("Energy units", role: .titleMedium)
                    SegmentedControl(
                        options: EnergyUnit.allCases,
                        selection: Binding(
                            get: { content.energyUnit },
                            set: { unit in
                                Task { await model.setEnergyUnit(unit) }
                            }
                        ),
                        accessibilityLabel: "Energy unit",
                        title: { unit in
                            unit == .kJ ? "kJ" : "kcal"
                        }
                    )
                    .disabled(model.isSavingEnergyUnit)
                    Text(
                        "Kilojoules are the default. Kilocalories show the same energy converted.",
                        role: .bodySmall,
                        colorRole: .onSurfaceVariant
                    )
                    if model.isSavingEnergyUnit {
                        SettingsProgressRow(message: "Saving your energy unit")
                    }
                }
            }
        }
    }
}
