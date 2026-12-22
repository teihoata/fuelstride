import Foundation
import FuelstrideDesign
import FuelstrideKit
import SwiftUI
import Testing
@testable import Fuelstride

@MainActor
private final class FakeEngineService: CoachEngineServicing {
    var consentStates: [Loadable<Consent>] = []
    var settingsResult: APIResult<AiSettingsResponse> = .failure(APIError(
        code: .internalError,
        message: "No settings"
    ))
    var threadStates: [Loadable<CoachThreadListResponse>] = [.empty]
    var proposalStates: [Loadable<ProposalListResponse>] = [.empty]
    private(set) var settingsCalls = 0

    func threads() -> AsyncStream<Loadable<CoachThreadListResponse>> {
        loadableStream(threadStates)
    }

    func thread(id: String) -> AsyncStream<Loadable<CoachThreadDetail>> {
        loadableStream([Loadable<CoachThreadDetail>.empty])
    }

    func pendingProposals() -> AsyncStream<Loadable<ProposalListResponse>> {
        loadableStream(proposalStates)
    }

    func consent() -> AsyncStream<Loadable<Consent>> {
        loadableStream(consentStates)
    }

    func createThread(_ body: CoachThreadCreateBody) async -> APIResult<CoachThread> {
        .offline
    }

    func sendMessage(threadId: String, content: String) -> AsyncThrowingStream<CoachStreamEvent, Error> {
        AsyncThrowingStream { continuation in continuation.finish() }
    }

    func acceptProposal(id: String) async -> APIResult<Proposal> {
        .offline
    }

    func rejectProposal(id: String) async -> APIResult<Proposal> {
        .offline
    }

    func aiSettings() async -> APIResult<AiSettingsResponse> {
        settingsCalls += 1
        return settingsResult
    }
}

@MainActor
private struct FakeOnDeviceProvider: CoachOnDeviceProviding {
    var reason: OnDeviceCoachAvailability = .available
    var model: OnDeviceCoachConversationModel?

    func availability() -> OnDeviceCoachAvailability {
        reason
    }

    func makeConversationModel() -> OnDeviceCoachConversationModel? {
        model
    }
}

private struct TestRuntime: OnDeviceCoachRuntime {
    var availability: OnDeviceCoachAvailability = .available
    var contextSize: Int = 4000

    func tokenCount(for text: String) async -> Int {
        max(1, text.split { $0.isWhitespace }.count)
    }

    func makeSession(instructions: String) -> any OnDeviceCoachSession {
        TestSession()
    }
}

private final class TestSession: OnDeviceCoachSession, @unchecked Sendable {
    func streamResponse(to prompt: String) -> AsyncThrowingStream<String, Error> {
        AsyncThrowingStream { continuation in
            continuation.yield("Readiness is 78.")
            continuation.finish()
        }
    }
}

private struct TestDataProvider: CoachLocalDataProvider {
    func loadLocalData(now: Date) async -> CoachLocalData {
        CoachLocalData(consent: nil, now: now)
    }
}

private func makeSettings(source: AiKeySource, provider: AiProvider? = .gemini) -> AiSettingsResponse {
    AiSettingsResponse(
        provider: provider,
        keySet: source != .none,
        keyHint: source == .personal ? "WXYZ" : nil,
        source: source,
        updatedAt: "2026-12-21T00:00:00Z"
    )
}

@MainActor
private func makeEnvironment() -> AppEnvironment {
    AppEnvironment(
        apiBaseURL: URL(string: "http://localhost:8787")
            ?? URL(fileURLWithPath: "/"),
        defaults: UserDefaults(suiteName: "CoachOnDeviceEngineTests") ?? .standard
    )
}

@MainActor
@Suite struct CoachOnDeviceEngineTests {
    @Test func choosesServerWhenSettingsHasPersonalKey() async throws {
        let service = FakeEngineService()
        service.consentStates = [.content(try makeConsent(), isStale: false)]
        service.settingsResult = .success(makeSettings(source: .personal, provider: .gemini))
        let root = CoachRootModel(service: service, onDevice: FakeOnDeviceProvider())

        await root.start()

        guard case .server(let model) = root.phase else {
            Issue.record("Expected the server engine")
            return
        }
        #expect(model.engineEyebrow == "Gemini")
        #expect(service.settingsCalls == 1)
    }

    @Test func choosesServerWithOperatorKeyAndNamesClaude() async throws {
        let service = FakeEngineService()
        service.consentStates = [.content(try makeConsent(), isStale: false)]
        service.settingsResult = .success(makeSettings(source: .operatorKey, provider: .anthropic))
        let root = CoachRootModel(service: service, onDevice: FakeOnDeviceProvider())

        await root.start()

        guard case .server(let model) = root.phase else {
            Issue.record("Expected the server engine")
            return
        }
        #expect(model.engineEyebrow == "Claude")
    }

    @Test func choosesOnDeviceWhenNoServerKeyAndModelIsAvailable() async throws {
        let service = FakeEngineService()
        service.consentStates = [.content(try makeConsent(), isStale: false)]
        service.settingsResult = .success(makeSettings(source: .none))
        let model = OnDeviceCoachConversationModel(
            runtime: TestRuntime(),
            dataProvider: TestDataProvider(),
            store: InMemoryOnDeviceCoachConversationStore()
        )
        let root = CoachRootModel(
            service: service,
            onDevice: FakeOnDeviceProvider(reason: .available, model: model)
        )

        await root.start()

        guard case .onDevice(let active) = root.phase else {
            Issue.record("Expected the on-device engine")
            return
        }
        #expect(active === model)
    }

    @Test func showsConnectAnAIWhenNoEngineIsAvailable() async throws {
        for availability in [
            OnDeviceCoachAvailability.appleIntelligenceOff,
            .modelNotReady,
            .deviceNotEligible
        ] {
            let service = FakeEngineService()
            service.consentStates = [.content(try makeConsent(), isStale: false)]
            service.settingsResult = .success(makeSettings(source: .none))
            let root = CoachRootModel(
                service: service,
                onDevice: FakeOnDeviceProvider(reason: availability)
            )

            await root.start()

            guard case .unavailable(let reason) = root.phase else {
                Issue.record("Expected Connect an AI for \(availability)")
                continue
            }
            #expect(reason == availability)
        }
    }

    @Test func consentOffBlocksEvenWithServerKey() async throws {
        let service = FakeEngineService()
        service.consentStates = [.content(try makeConsent(aiProcessing: false), isStale: false)]
        service.settingsResult = .success(makeSettings(source: .personal))
        let root = CoachRootModel(service: service, onDevice: FakeOnDeviceProvider())

        await root.start()

        guard case .noConsent = root.phase else {
            Issue.record("Expected AI off")
            return
        }
        #expect(service.settingsCalls == 0)
    }

    @Test func signOutDeletesTheOnDeviceConversation() async {
        let store = FileOnDeviceCoachConversationStore.live()
        await store.save([
            OnDeviceCoachMessage(id: "1", role: .user, text: "How was my week?"),
            OnDeviceCoachMessage(id: "2", role: .assistant, text: "You trained four times.")
        ])
        let saved = await store.load()
        #expect(saved.count == 2)

        let environment = makeEnvironment()
        environment.signOut()

        let afterSignOut = await store.load()
        #expect(afterSignOut.isEmpty)
    }

    @Test func onDevicePreviewStatesCoverEveryRequiredState() {
        let required: [CoachPreviewState] = [
            .onDeviceEmpty,
            .onDeviceConversation,
            .onDeviceStreaming,
            .onDeviceFailed,
            .onDeviceRestarted,
            .onDeviceCannotDo,
            .modelNotAvailable,
            .modelDownloading,
            .appleIntelligenceOff
        ]
        for state in required {
            #expect(CoachPreviewState.allCases.contains(state))
        }
        #expect(OnDeviceCoachCopy.eyebrow == "On this iPhone")
        #expect(OnDeviceCoachCopy.unavailableMessage(.appleIntelligenceOff)
            .contains("Settings › Apple Intelligence & Siri"))
        #expect(AccessibilityText.bubble(isPerson: false, text: "Readiness is 78.")
            == "Coach: Readiness is 78.")
    }
}
