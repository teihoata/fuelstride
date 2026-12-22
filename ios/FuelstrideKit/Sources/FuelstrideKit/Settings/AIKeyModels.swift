import Foundation

/// The AI key endpoints used by the AI screen in Settings and onboarding.
public protocol AiKeyServicing: Sendable {
    func getAiSettings() async -> APIResult<AiSettingsResponse>
    func updateAiSettings(_ body: UpdateAiSettingsBody) async -> APIResult<AiSettingsResponse>
    func deleteAiSettings() async -> APIResult<EmptyResponse>
}

extension APIClient: AiKeyServicing {}

/// The links the AI key screen opens in the browser. Checked against Google's Gemini API
/// documentation and the Claude Platform documentation on 22/12/2026.
public enum AIPortal {
    public static let geminiKeyPageURLString = "https://aistudio.google.com/apikey"
    public static let claudeKeyPageURLString = "https://platform.claude.com/keys/api-keys"
    public static let privacyTextURLString =
        "https://github.com/teihoata/fuelstride/blob/main/docs/PRIVACY.md"

    public static var geminiKeyPageURL: URL? {
        URL(string: geminiKeyPageURLString)
    }

    public static var claudeKeyPageURL: URL? {
        URL(string: claudeKeyPageURLString)
    }

    public static var privacyTextURL: URL? {
        URL(string: privacyTextURLString)
    }

    /// The key page for one provider.
    public static func keyPageURL(for provider: AiProvider) -> URL? {
        switch provider {
        case .gemini: geminiKeyPageURL
        case .anthropic: claudeKeyPageURL
        }
    }
}

/// Whose AI key is in use, derived only from the settings response.
public enum AiKeyStatus: Equatable, Sendable {
    case personal(provider: AiProvider?, keyHint: String?)
    case server
    case none

    public init(_ response: AiSettingsResponse) {
        switch response.source {
        case .personal:
            self = .personal(
                provider: response.provider,
                keyHint: Self.cleanHint(response.keyHint)
            )
        case .operatorKey:
            self = .server
        case .none:
            self = .none
        }
    }

    /// True when a personal key is stored and can be removed.
    public var isPersonal: Bool {
        if case .personal = self { return true }
        return false
    }

    /// True when any AI key (personal or this server's) is available.
    public var isUsable: Bool {
        self != .none
    }

    /// The state line at the top of the AI screen, in plain words.
    public var title: String {
        switch self {
        case .personal(let provider, let hint):
            let base: String
            switch provider {
            case .gemini: base = "Using your Gemini key"
            case .anthropic: base = "Using your Claude key"
            case nil: base = "Using your personal AI key"
            }
            if let hint {
                return "\(base) (ends \(hint))"
            }
            return base
        case .server:
            return "Using this server's AI"
        case .none:
            return "No AI connected yet"
        }
    }

    /// One plain line saying what the current state means for AI features.
    public var detail: String {
        switch self {
        case .personal(let provider, _):
            switch provider {
            case .gemini:
                return "Coach, plan and meal generation, and receipt reading use your Gemini key."
            case .anthropic:
                return "Coach, plan and meal generation, and receipt reading use your Claude key."
            case nil:
                return "Coach, plan and meal generation, and receipt reading use your own key."
            }
        case .server:
            return "Coach, plan and meal generation, and receipt reading use the key set up for this server."
        case .none:
            return "Coach, plan and meal generation, and receipt reading are off until you connect a key."
        }
    }

    /// The provider whose key is in use, if personal.
    public var provider: AiProvider? {
        if case .personal(let provider, _) = self { return provider }
        return nil
    }

    /// The last four characters shown as a hint, if any.
    public var keyHint: String? {
        if case .personal(_, let keyHint) = self { return keyHint }
        return nil
    }

    /// The person's own message after removing a key and landing in this state.
    public var removedMessage: String {
        switch self {
        case .personal:
            return title
        case .server:
            return "You're using this server's AI now."
        case .none:
            return "No AI connected yet. Coach, plan and meal generation, and receipt reading are off."
        }
    }

    private static func cleanHint(_ hint: String?) -> String? {
        guard let hint else { return nil }
        let trimmed = hint.trimmingCharacters(in: .whitespacesAndNewlines)
        return trimmed.isEmpty ? nil : trimmed
    }
}

/// A plain reason an AI key request failed. Server reasons for a rejected key are kept as sent.
public enum AiKeyFailure: Equatable, Sendable {
    case offline
    case api(code: APIErrorCode, message: String)

    public init(_ error: APIError) {
        self = .api(code: error.code, message: error.message)
    }

    public var message: String {
        switch self {
        case .offline:
            return "You're offline. Connect to the internet and try again."
        case .api(let code, let message):
            let trimmed = message.trimmingCharacters(in: .whitespacesAndNewlines)
            if !trimmed.isEmpty && Self.usesServerMessage(code) {
                return trimmed
            }
            return Self.defaultMessage(for: code)
        }
    }

    private static func usesServerMessage(_ code: APIErrorCode) -> Bool {
        switch code {
        case .validationError, .upstreamError, .rateLimited, .featureUnavailable:
            return true
        case .unauthorized, .forbidden, .consentRequired, .notFound, .conflict, .payloadTooLarge,
             .unsupportedMediaType, .internalError:
            return false
        }
    }

    // swiftlint:disable:next cyclomatic_complexity
    private static func defaultMessage(for code: APIErrorCode) -> String {
        switch code {
        case .unauthorized:
            return "Your session has expired. Sign in again."
        case .forbidden:
            return "You don't have access to that."
        case .validationError:
            return "Check the key and try again."
        case .notFound:
            return "We couldn't find that. Try again."
        case .conflict:
            return "Something changed. Refresh and try again."
        case .rateLimited:
            return "Too many tries. Wait a minute, then try again."
        case .featureUnavailable:
            return "This isn't available right now. Try again later."
        case .payloadTooLarge:
            return "That was too large. Try again."
        case .unsupportedMediaType:
            return "That type isn't supported. Try again."
        case .consentRequired:
            return "Turn on AI features first."
        case .upstreamError:
            return "The provider couldn't check your key right now. Try again shortly."
        case .internalError:
            return "Something went wrong on our side. Try again."
        }
    }
}

public enum AiKeyNoticeKind: Equatable, Sendable {
    case success
    case error
    case warning
    case info
}

public struct AiKeyNotice: Equatable, Sendable {
    public let kind: AiKeyNoticeKind
    public let title: String
    public let message: String?

    public init(kind: AiKeyNoticeKind, title: String, message: String? = nil) {
        self.kind = kind
        self.title = title
        self.message = message
    }
}

public enum AiKeyLoadState: Equatable, Sendable {
    case loading
    case loaded(AiKeyStatus)
    case error(AiKeyFailure)
}

/// Plain copy for the AI key screen, shared by Settings, onboarding and tests.
public enum AiKeyCopy {
    public static let screenTitle = "AI"

    public static func providerName(_ provider: AiProvider) -> String {
        switch provider {
        case .gemini: "Gemini"
        case .anthropic: "Claude"
        }
    }

    public static func companyName(_ provider: AiProvider) -> String {
        switch provider {
        case .gemini: "Google"
        case .anthropic: "Anthropic"
        }
    }

    public static func connectTitle(_ provider: AiProvider) -> String {
        "Connect \(providerName(provider))"
    }

    public static func getKeyStepTitle(_ provider: AiProvider) -> String {
        switch provider {
        case .gemini: "Get a free key from Google"
        case .anthropic: "Get a key from Anthropic"
        }
    }

    public static func getKeyActionTitle(_ provider: AiProvider) -> String {
        switch provider {
        case .gemini: "Open Google AI Studio"
        case .anthropic: "Open Claude Console"
        }
    }

    public static func getKeyStepDetail(_ provider: AiProvider) -> String {
        switch provider {
        case .gemini:
            "Opens Google AI Studio in your browser. Create an API key and copy it."
        case .anthropic:
            "Opens the Claude Console in your browser. Create an API key and copy it."
        }
    }

    public static let pasteStepTitle = "Copy the key there, then come back"
    public static let pasteStepDetail =
        "Copy the whole key on that page, then come back here to paste it."
    public static let pasteButtonTitle = "Paste key"

    public static let saveStepTitle = "Check and save"
    public static let keyFieldLabel = "API key"
    public static let keyFieldPrompt = "Paste or type your key"
    public static let saveButtonTitle = "Check and save"
    public static let successTitle = "Key saved"
    public static let saveErrorTitle = "Couldn't save that key"

    public static func saveStepDetail(_ provider: AiProvider) -> String {
        "Fuelstride sends it to your server, checks it with \(companyName(provider)), "
            + "then stores it encrypted."
    }

    public static func checkingMessage(_ provider: AiProvider) -> String {
        "Checking your key with \(companyName(provider))…"
    }

    public static func saveSuccessMessage(_ status: AiKeyStatus) -> String {
        "\(status.title)."
    }

    public static let removeButtonTitle = "Remove my key"
    public static let removeConfirmTitle = "Remove your key?"
    public static let removeConfirmMessage =
        "Coach, plan and meal generation, and receipt reading will use this server's AI, "
        + "or switch off if it has no key."
    public static let removeConfirmAction = "Remove key"
    public static let cancelTitle = "Cancel"
    public static let removedTitle = "Key removed"
    public static let removeErrorTitle = "Couldn't remove your key"

    public static func privacyText(_ provider: AiProvider) -> String {
        "Your key stays on the Fuelstride server you use, encrypted. Your data is sent to "
            + "\(companyName(provider)) under your own account and its terms."
    }

    public static let privacyLinkTitle = "Privacy policy"

    public static let step1Title = "Step 1"
    public static let step2Title = "Step 2"
    public static let step3Title = "Step 3"
}
