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
                onSignOut: environment.signOut
            )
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

    @ViewBuilder
    private func contentScreen(_ content: SettingsRootContent, isStale: Bool) -> some View {
        Screen {
            if isStale {
                Banner(
                    "Showing saved details",
                    message: "Connect to the internet to refresh your account.",
                    kind: .warning
                )
            }
            ListGroup {
                ForEach(Array(rows(for: content).enumerated()), id: \.element.id) { index, row in
                    NavigationLink(value: row.route) {
                        ListRow(
                            row.title,
                            subtitle: row.subtitle,
                            systemImage: row.symbol,
                            showsChevron: true,
                            showsDivider: index < rows(for: content).count - 1
                        )
                    }
                    .buttonStyle(PressedButtonStyle())
                }
            }
        }
    }

    private func rows(for content: SettingsRootContent) -> [SettingsRootRow] {
        [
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
            ),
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
            ),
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

private struct SettingsRootRow: Identifiable {
    let route: SettingsRoute
    let title: String
    let subtitle: String?
    let symbol: FuelstrideSymbol

    var id: SettingsRoute { route }
}
