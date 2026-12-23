import Foundation
import FuelstrideKit
import Observation

/// The Coach tab's engine coordinator: picks the server coach, the on-device coach or the
/// Connect an AI state from consent, AI settings and model availability.
@MainActor
@Observable
final class CoachRootModel {
    enum Phase {
        case loading
        case noConsent
        case error(CoachErrorState)
        case server(CoachViewModel)
        case onDevice(OnDeviceCoachConversationModel)
        case unavailable(OnDeviceCoachAvailability)
    }

    private(set) var phase: Phase = .loading

    @ObservationIgnored private let service: any CoachEngineServicing
    @ObservationIgnored private let onDevice: any CoachOnDeviceProviding
    @ObservationIgnored private var hasStarted = false

    init(
        service: any CoachEngineServicing,
        onDevice: any CoachOnDeviceProviding
    ) {
        self.service = service
        self.onDevice = onDevice
    }

    func start() async {
        guard !hasStarted else { return }
        hasStarted = true
        await load()
    }

    func reload() async {
        hasStarted = true
        await load()
    }

    private func load() async {
        phase = .loading
        let consentState = await lastState(service.consent())
        switch consentState {
        case .content(let consent, _):
            await chooseEngine(consent: consent)
        case .empty:
            phase = .noConsent
        case .error(let error):
            if case .api(let apiError) = error, apiError.code == .featureUnavailable {
                phase = .unavailable(.unknown)
            } else {
                phase = .error(errorState(for: error))
            }
        case .loading, .refreshFailed:
            phase = .error(.message("The coach could not check your AI setting. Try again."))
        }
    }

    private func chooseEngine(consent: Consent) async {
        guard consent.aiProcessing else {
            phase = .noConsent
            return
        }
        var settings: AiSettingsResponse?
        let settingsResult = await service.aiSettings()
        if case .success(let response) = settingsResult {
            settings = response
        }
        let availability = onDevice.availability()
        let decision = CoachEngineResolver.decide(
            consent: consent,
            aiSettings: settings,
            availability: availability
        )
        switch decision {
        case .needsConsent:
            phase = .noConsent
        case .server(let provider):
            let model = CoachViewModel(service: service)
            model.engineEyebrow = CoachEngineResolver.engineEyebrow(provider: provider)
            phase = .server(model)
            await model.startAfterConsentCheck()
        case .onDevice:
            guard let model = onDevice.makeConversationModel() else {
                phase = .unavailable(availability)
                return
            }
            await model.load()
            phase = .onDevice(model)
        case .connectAI(let availability):
            phase = .unavailable(availability)
        }
    }

    private func errorState(for error: LoadError) -> CoachErrorState {
        switch error {
        case .offline:
            return .offline
        case .api(let apiError):
            return .message(apiError.message.isEmpty
                ? "The coach could not check your AI setting. Try again."
                : apiError.message)
        }
    }

    private func lastState<Value: Sendable>(
        _ stream: AsyncStream<Loadable<Value>>
    ) async -> Loadable<Value> {
        var last: Loadable<Value> = .loading
        for await state in stream {
            if case .refreshFailed = state { continue }
            last = state
        }
        return last
    }
}
