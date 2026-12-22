import Foundation

/// How ready Apple's on-device language model is on this device, mapped from the framework's
/// availability reasons so the logic stays testable on Linux.
public enum OnDeviceCoachAvailability: String, Equatable, Sendable, CaseIterable {
    case available
    case modelNotReady
    case appleIntelligenceOff
    case deviceNotEligible
    case unknown

    public var isAvailable: Bool {
        self == .available
    }
}

/// Which engine answers on the Coach tab.
public enum CoachEngineDecision: Equatable, Sendable {
    /// AI processing consent is off or missing. Nothing runs.
    case needsConsent
    /// The server coach, with the provider whose key is configured (personal or operator).
    case server(provider: AiProvider?)
    /// Apple's on-device model, with no key and nothing leaving the phone.
    case onDevice
    /// No engine is usable; show the existing Connect an AI state for this reason.
    case connectAI(availability: OnDeviceCoachAvailability)
}

/// Picks the coach's engine in the documented order: consent first, then the server coach when
/// `GET /v1/settings/ai` says `personal` or `operator`, then the on-device model when available,
/// then the Connect an AI state.
public enum CoachEngineResolver {
    public static func decide(
        consent: Consent?,
        aiSettings: AiSettingsResponse?,
        availability: OnDeviceCoachAvailability
    ) -> CoachEngineDecision {
        guard let consent, consent.aiProcessing else {
            return .needsConsent
        }
        if let source = aiSettings?.source, source == .personal || source == .operatorKey {
            return .server(provider: aiSettings?.provider)
        }
        if availability.isAvailable {
            return .onDevice
        }
        return .connectAI(availability: availability)
    }

    /// The eyebrow line naming which engine is answering.
    public static func engineEyebrow(provider: AiProvider?) -> String {
        guard let provider else { return CoachCopy.eyebrow }
        return AiKeyCopy.providerName(provider)
    }
}

/// Plain copy for the on-device coach and its states.
public enum OnDeviceCoachCopy {
    public static let eyebrow = "On this iPhone"
    public static let detail = "The coach reads your data on this phone and answers your questions "
        + "about it. It cannot change your plans or meals."
    public static let suggestions = [
        "How was my week?",
        "What should I eat today?",
        "What's on my shopping list?"
    ]
    public static let restartNotice =
        "This conversation was getting long, so I started a fresh session with a short summary."
    public static let connectAITitle = "Connect an AI"
    public static let retryTitle = "Try again"
    public static let checkingAgainTitle = "Check again"

    public static func unavailableTitle(_ availability: OnDeviceCoachAvailability) -> String {
        switch availability {
        case .appleIntelligenceOff:
            return "Turn on Apple Intelligence"
        case .modelNotReady:
            return "Coach is getting ready"
        case .deviceNotEligible:
            return "Not available on this iPhone"
        case .unknown:
            return "Coach is switched off"
        case .available:
            return "Coach is getting ready"
        }
    }

    public static func unavailableMessage(_ availability: OnDeviceCoachAvailability) -> String {
        switch availability {
        case .appleIntelligenceOff:
            return "Open Settings › Apple Intelligence & Siri and switch on Apple Intelligence "
                + "to use the on-device coach. Or connect a Gemini or Claude key now."
        case .modelNotReady:
            return "Apple Intelligence is still downloading the on-device model. Try again in a "
                + "little while, or connect an AI now."
        case .deviceNotEligible:
            return "This iPhone doesn't support Apple Intelligence. Connect a Gemini or Claude "
                + "key to use the coach."
        case .unknown, .available:
            return "The coach isn't set up on this server yet. Add your own Gemini or Claude key, "
                + "or ask the person running this server to set one up."
        }
    }

    public static func failureMessage(_ error: OnDeviceCoachError) -> String {
        switch error {
        case .contextExceeded:
            return "This conversation is too long for the on-device coach. Start a new conversation."
        case .rateLimited:
            return "The on-device coach is busy. Wait a moment and try again."
        case .refused:
            return "I can't help with that. Try asking about your training, fuel or shopping list."
        case .modelNotReady:
            return "The on-device model isn't ready yet. Try again in a little while."
        case .messageTooLong:
            return "That message is too long for the on-device coach. Shorten it and try again."
        case .failed:
            return "The on-device coach couldn't reply. Try again."
        }
    }
}
