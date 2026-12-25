import FuelstrideDesign
import SwiftUI
import Testing
import UIKit
@testable import Fuelstride

/// One Settings screen.
enum SettingsRenderScreen: String, CaseIterable, Sendable {
    case root
    case account
    case connections
    case privacy
    case agents
    case appearance
    case about
}

/// A sheet that opens over a Settings screen.
enum SettingsRenderSheet: String, CaseIterable, Sendable {
    case editProfile
    case createToken
    case tokenSecret
}

/// The state a Settings screen is rendered in.
enum SettingsRenderState: String, CaseIterable, Sendable {
    case content
    case loading
    case empty
    case offline
    case error
    case stale
}

struct SettingsRenderCase: Sendable, CustomStringConvertible {
    let screen: SettingsRenderScreen
    let state: SettingsRenderState
    let mode: PreviewMode

    var description: String {
        "settings-\(screen.rawValue)-\(state.rawValue)-\(mode.rawValue)"
    }
}

let settingsRenderCases: [SettingsRenderCase] = SettingsRenderScreen.allCases.flatMap { screen in
    let states: [SettingsRenderState] = screen == .about ? [.content] : SettingsRenderState.allCases
    return states.flatMap { state in
        let modes: [PreviewMode] = state == .content ? PreviewMode.allCases : [.light, .dark]
        return modes.map { SettingsRenderCase(screen: screen, state: state, mode: $0) }
    }
}

@MainActor
@Suite(.serialized) struct SettingsRenderTests {
    @Test(arguments: settingsRenderCases)
    func rendersEverySettingsState(renderCase: SettingsRenderCase) async throws {
        let view = SettingsPreviewHost(renderCase.mode) {
            screen(renderCase.screen, renderCase.state)
        }
        let image = try await ScreenSnapshot.write(
            view,
            name: "settings-\(renderCase.screen.rawValue)-\(renderCase.state.rawValue)",
            mode: renderCase.mode
        )
        #expect(ScreenSnapshot.hasVisibleContent(image), "Expected \(renderCase.description) to render")
    }

    @Test(arguments: SettingsRenderSheet.allCases, PreviewMode.allCases)
    func rendersEverySettingsSheet(sheet: SettingsRenderSheet, mode: PreviewMode) async throws {
        let view = SettingsPreviewHost(mode) {
            sheetView(sheet)
        }
        let image = try await ScreenSnapshot.write(view, name: "settings-sheet-\(sheet.rawValue)", mode: mode)
        #expect(ScreenSnapshot.hasVisibleContent(image), "Expected \(sheet.rawValue) to render")
    }

    private func sheetView(_ sheet: SettingsRenderSheet) -> AnyView {
        switch sheet {
        case .editProfile:
            AnyView(SettingsProfileEditorScreen(
                model: SettingsPreviewData.editor(),
                onClose: {},
                onSaved: { _ in }
            ))
        case .createToken:
            AnyView(SettingsCreateTokenView(model: SettingsPreviewData.agents(.empty)))
        case .tokenSecret:
            AnyView(SettingsCreatedTokenView(
                created: SettingsPreviewData.createdToken,
                copied: false,
                onCopy: {},
                onDone: {}
            ))
        }
    }

    @Test func everySymbolExistsOnThisSystem() {
        let missing = FuelstrideSymbol.allCases.filter { UIImage(systemName: $0.systemName) == nil }
        #expect(missing.isEmpty, "Missing SF Symbols: \(missing.map(\.systemName))")
    }

    private func state<Content: Equatable & Sendable>(
        _ state: SettingsRenderState,
        _ content: Content
    ) -> SettingsScreenState<Content> {
        switch state {
        case .content: .content(content, isStale: false)
        case .stale: .content(content, isStale: true)
        case .loading: .loading
        case .empty: .empty
        case .offline: .error(.offline)
        case .error: .error(.message("The settings service is unavailable right now."))
        }
    }

    private func screen(_ screen: SettingsRenderScreen, _ renderState: SettingsRenderState) -> AnyView {
        switch screen {
        case .root:
            AnyView(SettingsRootScreen(
                model: SettingsPreviewData.root(state(renderState, SettingsPreviewData.rootContent))
            ))
        case .account:
            AnyView(SettingsAccountScreen(
                model: SettingsPreviewData.account(state(renderState, SettingsPreviewData.accountContent))
            )
            .environment(\.previewGoalState, .goal(GoalRenderData.goal)))
        case .connections:
            AnyView(SettingsConnectionsScreen(
                model: SettingsPreviewData.connections(state(renderState, SettingsPreviewData.connections))
            ))
        case .privacy:
            AnyView(SettingsPrivacyScreen(
                model: SettingsPreviewData.privacy(state(renderState, SettingsPreviewData.privacyContent))
            ))
        case .agents:
            AnyView(SettingsAgentsScreen(
                model: SettingsPreviewData.agents(state(renderState, SettingsPreviewData.agentsContent))
            ))
        case .appearance:
            AnyView(SettingsAppearanceScreen(
                model: SettingsPreviewData.appearance(
                    state(renderState, SettingsAppearanceContent(energyUnit: .kJ))
                )
            ))
        case .about:
            AnyView(SettingsAboutScreen(content: SettingsAboutContent.current()))
        }
    }
}
