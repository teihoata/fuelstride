import FuelstrideDesign
import FuelstrideKit
import SwiftUI

/// Settings, opened from the avatar in the Today header. Builds the live model from the environment.
struct SettingsRootView: View {
    @Environment(AppEnvironment.self) private var environment
    @Environment(ThemeSettings.self) private var theme
    @State private var model: SettingsRootViewModel?

    var body: some View {
        Group {
            if let model {
                SettingsRootScreen(model: model)
            } else {
                SettingsLoadingSection(title: "Settings")
                    .navigationTitle("Settings")
            }
        }
        .task {
            guard model == nil else { return }
            let baseURL = environment.apiBaseURL
            model = SettingsRootViewModel(
                services: SettingsLiveServices.makeService(baseURL: baseURL),
                healthService: SettingsLiveServices.makeHealthService(),
                theme: theme,
                mcpEndpoint: SettingsFormat.mcpEndpoint(baseURL: baseURL),
                onSignOut: environment.signOut,
                // Saving through the repository keeps the Fuel tab's cached profile current.
                mealPreferences: FuelLiveEnvironment.services(baseURL: baseURL).account
            ) {
                await LiveTrainingStack.shared.service.account.savedMe()
            }
        }
    }
}

/// The Settings list: Account, Connections, Privacy and data, Agents, Appearance and About.
struct SettingsRootScreen: View {
    let model: SettingsRootViewModel

    @Environment(\.dismiss) private var dismiss

    var body: some View {
        Group {
            switch model.state {
            case .loading:
                SettingsLoadingSection(title: "Settings")
            case .empty:
                Screen {
                    EmptyState(
                        title: "Nothing to set up yet",
                        message: "Sign in again to load your account and settings.",
                        systemImage: .settings
                    )
                }
            case .error(let error):
                SettingsErrorState(title: "Couldn't load Settings", error: error) {
                    Task { await model.load() }
                }
            case .content(let content, let isStale):
                contentScreen(content, isStale: isStale)
            }
        }
        .navigationTitle("Settings")
        .toolbar {
            ToolbarItem(placement: .topBarTrailing) {
                SwiftUI.Button("Done") { dismiss() }
            }
        }
        .navigationDestination(for: SettingsRoute.self) { route in
            destination(for: route)
        }
        .task { await model.loadIfNeeded() }
    }

    private func contentScreen(_ content: SettingsRootContent, isStale: Bool) -> some View {
        Screen {
            ForEach(sections(for: content)) { section in
                VStack(alignment: .leading, spacing: GeneratedTokens.Spacing.sm) {
                    SectionEyebrow(section.title)
                    ListGroup {
                        ForEach(section.rows) { row in
                            NavigationLink(value: row.route) {
                                ListRow(
                                    row.title,
                                    subtitle: row.subtitle,
                                    systemImage: row.symbol,
                                    showsChevron: true,
                                    showsDivider: row.id != section.rows.last?.id,
                                    iconEnergy: section.energy
                                )
                            }
                            .buttonStyle(PressedButtonStyle())
                        }
                    }
                }
                .padding(.bottom, GeneratedTokens.Spacing.sm)
            }
        }
        .toast(isStale ? "Showing saved details. Connect to the internet to refresh your account." : nil)
    }

    private func sections(for content: SettingsRootContent) -> [SettingsRootSection] {
        [
            SettingsRootSection(title: "You", energy: .stride, rows: [
                SettingsRootRow(
                    route: .account,
                    title: "Account",
                    subtitle: content.email,
                    symbol: .account
                ),
                SettingsRootRow(
                    route: .connections,
                    title: "Connections",
                    subtitle: content.connectionsSummary,
                    symbol: .connections
                )
            ]),
            SettingsRootSection(title: "Your data", energy: .dusk, rows: [
                SettingsRootRow(
                    route: .ai,
                    title: "AI",
                    subtitle: "Gemini, Claude or this server's AI",
                    symbol: .ai
                ),
                SettingsRootRow(
                    route: .privacy,
                    title: "Privacy and data",
                    subtitle: "AI consent, export and deletion",
                    symbol: .privacy
                ),
                SettingsRootRow(
                    route: .agents,
                    title: "Agents",
                    subtitle: "Personal access tokens and MCP",
                    symbol: .agents
                )
            ]),
            SettingsRootSection(title: "The app", energy: .fuel, rows: [
                SettingsRootRow(
                    route: .appearance,
                    title: "Appearance",
                    subtitle: "Theme, colour and energy units",
                    symbol: .appearance
                ),
                SettingsRootRow(
                    route: .about,
                    title: "About",
                    subtitle: "Version, licences and attributions",
                    symbol: .about
                )
            ])
        ]
    }

    @ViewBuilder
    private func destination(for route: SettingsRoute) -> some View {
        switch route {
        case .account:
            SettingsAccountScreen(model: model.makeAccountModel())
        case .connections:
            SettingsConnectionsScreen(model: model.makeConnectionsModel())
        case .ai:
            SettingsAiKeyScreen(model: model.makeAiKeyModel())
        case .privacy:
            SettingsPrivacyScreen(model: model.makePrivacyModel())
        case .agents:
            SettingsAgentsScreen(model: model.makeAgentsModel())
        case .appearance:
            SettingsAppearanceScreen(model: model.makeAppearanceModel())
        case .about:
            SettingsAboutScreen(content: model.aboutContent)
        }
    }
}

private struct SettingsRootSection: Identifiable {
    let title: String
    let energy: Energy
    let rows: [SettingsRootRow]

    var id: String { title }
}

private struct SettingsRootRow: Identifiable {
    let route: SettingsRoute
    let title: String
    let subtitle: String?
    let symbol: FuelstrideSymbol

    var id: SettingsRoute { route }
}
