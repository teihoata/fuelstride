import FuelstrideDesign
import FuelstrideKit
import SwiftUI
import Testing
@testable import Fuelstride

/// Answers the key screen's requests; reading the list never finishes, so each render stays put.
private struct RenderKeyService: ConnectionKeyServicing {
    var keyResult: APIResult<Connection> = .offline

    func listConnections(query: PaginationQuery) async -> APIResult<ConnectionListResponse> {
        try? await Task.sleep(for: .seconds(600))
        return .offline
    }

    func setConnectionKey(provider: SourceId, _ body: ConnectionKeyBody) async -> APIResult<Connection> {
        keyResult
    }

    func deleteConnection(provider: SourceId) async -> APIResult<EmptyResponse> {
        .success(EmptyResponse())
    }
}

private let syncedAt = "2026-12-22T01:00:00Z"
private let exampleKey = "example-garmin-key"

enum GarminKeyRenderState: String, CaseIterable, Sendable {
    case form
    case pasted
    case checking
    case rejected
    case unreachable
    case offline
    case unavailable
    case saved
    case firstSync
    case connected
    case attention
    case replacing
    case expired
    case confirmDisconnect
    case disconnected

    @MainActor
    // swiftlint:disable:next cyclomatic_complexity
    func model() async throws -> GarminKeyViewModel {
        switch self {
        case .form, .pasted, .checking:
            return try make(.disconnected, key: self == .form ? "" : exampleKey, isChecking: self == .checking)
        case .rejected:
            return try await failed(.failure(APIError(code: .validationError, message: "Rejected")))
        case .unreachable:
            return try await failed(.failure(APIError(code: .upstreamError, message: "Down")))
        case .offline:
            return try await failed(.offline)
        case .unavailable:
            return try await failed(.failure(APIError(code: .featureUnavailable, message: "Off")))
        case .saved:
            let saved = try #require(garminKeyPreviewConnection(.connected))
            return try await failed(.success(saved))
        case .firstSync:
            return try make(.connected)
        case .connected, .confirmDisconnect, .disconnected:
            let model = try make(.connected, synced: syncedAt)
            if self == .confirmDisconnect {
                model.requestDisconnect()
            } else if self == .disconnected {
                await model.confirmDisconnect()
            }
            return model
        case .attention:
            return try make(.error, synced: syncedAt)
        case .replacing:
            return try make(.connected, synced: syncedAt, isReplacing: true)
        case .expired:
            return try make(.needsReauth, synced: syncedAt)
        }
    }

    @MainActor
    private func make(
        _ status: ConnectionStatus,
        synced: String? = nil,
        key: String = "",
        isChecking: Bool = false,
        isReplacing: Bool = false,
        result: APIResult<Connection> = .offline
    ) throws -> GarminKeyViewModel {
        GarminKeyViewModel(
            service: RenderKeyService(keyResult: result),
            connection: try #require(garminKeyPreviewConnection(status, lastSyncedAt: synced)),
            keyDraft: key,
            isChecking: isChecking,
            isReplacing: isReplacing
        )
    }

    /// The screen after one press of Connect.
    @MainActor
    private func failed(_ result: APIResult<Connection>) async throws -> GarminKeyViewModel {
        let model = try make(.disconnected, key: exampleKey, result: result)
        await model.connect()
        return model
    }
}

@MainActor
@Suite(.serialized) struct GarminKeyRenderTests {
    @Test(arguments: GarminKeyRenderState.allCases, PreviewMode.allCases)
    func rendersEveryGarminKeyState(state: GarminKeyRenderState, mode: PreviewMode) async throws {
        let model = try await state.model()
        let view = SettingsPreviewHost(mode) {
            GarminKeyScreen(model: model)
        }
        // Tall enough for the whole page; the alert is centred, so it keeps a phone's height.
        let tall: CGFloat? = state == .confirmDisconnect ? nil : mode == .largestText ? 3000 : 1300
        let image = try await ScreenSnapshot.write(
            view,
            name: "garmin-\(state.rawValue)",
            mode: mode,
            tallHeight: tall
        )
        #expect(ScreenSnapshot.hasVisibleContent(image), "Expected \(state.rawValue) to render")
    }

    @Test(arguments: [ConnectionStatus.disconnected, .connected, .needsReauth], PreviewMode.allCases)
    func rendersTheGarminCardInConnections(status: ConnectionStatus, mode: PreviewMode) async throws {
        let garmin = try #require(garminKeyPreviewConnection(status, lastSyncedAt: syncedAt))
        let model = SettingsPreviewData.connections(.content([garmin], isStale: false))
        let view = SettingsPreviewHost(mode) {
            SettingsConnectionsScreen(model: model)
        }
        let image = try await ScreenSnapshot.write(view, name: "garmin-card-\(status.rawValue)", mode: mode)
        #expect(ScreenSnapshot.hasVisibleContent(image))
    }

    @Test(arguments: PreviewMode.allCases)
    func rendersTheGarminRowInOnboarding(mode: PreviewMode) async throws {
        let model = OnboardingPreviewFactory.connectSources(.garminKey)
        await model.loadConnections()
        let view = OnboardingPreviewHost(mode) {
            ConnectSourcesStepView(
                model: model,
                canGoBack: true,
                onBack: {},
                onContinue: {},
                onSignInAgain: {}
            )
        }
        // The Garmin row sits below Apple Health, so the page is drawn tall enough to reach it.
        let image = try await ScreenSnapshot.write(
            view,
            name: "garmin-onboarding",
            mode: mode,
            tallHeight: mode == .largestText ? 3000 : 1300
        )
        #expect(ScreenSnapshot.hasVisibleContent(image))
    }
}
