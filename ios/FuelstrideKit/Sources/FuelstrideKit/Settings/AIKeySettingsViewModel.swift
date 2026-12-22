import Foundation
import Observation

/// Drives the AI key screen in Settings and onboarding: loads who is in use, checks and saves a
/// pasted or typed key, and removes a personal key after confirmation.
///
/// The key draft is kept only in memory, is cleared as soon as each request finishes, and is
/// never placed in notices, status lines or logs.
@MainActor
@Observable
public final class AiKeySettingsViewModel {
    public private(set) var loadState: AiKeyLoadState
    public private(set) var selectedProvider: AiProvider
    public private(set) var isSaving: Bool
    public private(set) var isRemoving: Bool
    public private(set) var isShowingRemoveConfirmation = false
    public private(set) var notice: AiKeyNotice?

    /// The secure field's in-memory draft. It is cleared after every save request and when the
    /// provider changes.
    public var keyDraft: String

    @ObservationIgnored private let service: any AiKeyServicing
    @ObservationIgnored private var hasLoaded: Bool

    public init(
        service: any AiKeyServicing,
        initialState: AiKeyLoadState? = nil,
        initialProvider: AiProvider? = nil,
        initialKeyDraft: String = "",
        initialNotice: AiKeyNotice? = nil,
        initialIsSaving: Bool = false,
        initialIsRemoving: Bool = false
    ) {
        self.service = service
        let state = initialState ?? .loading
        self.loadState = state
        self.hasLoaded = initialState != nil
        self.selectedProvider = initialProvider ?? Self.defaultProvider(for: state)
        self.keyDraft = initialKeyDraft
        self.notice = initialNotice
        self.isSaving = initialIsSaving
        self.isRemoving = initialIsRemoving
    }

    /// The state line and detail for the loaded status.
    public var status: AiKeyStatus? {
        if case .loaded(let status) = loadState {
            return status
        }
        return nil
    }

    public var isPersonalKeySet: Bool {
        status?.isPersonal == true
    }

    /// Whether AI features can be used with the current key (personal or this server's).
    public var isAIUsable: Bool {
        status?.isUsable == true
    }

    public var trimmedKey: String {
        keyDraft.trimmingCharacters(in: .whitespacesAndNewlines)
    }

    /// Whether a key has been typed or pasted and is waiting to be checked.
    public var hasKeyInMemory: Bool {
        !trimmedKey.isEmpty
    }

    public var canSave: Bool {
        hasKeyInMemory && !isSaving && !isRemoving
    }

    public var canRemove: Bool {
        isPersonalKeySet && !isSaving && !isRemoving
    }

    public var saveProgressText: String {
        AiKeyCopy.checkingMessage(selectedProvider)
    }

    public func loadIfNeeded() async {
        guard !hasLoaded else { return }
        await load()
    }

    public func load() async {
        hasLoaded = true
        loadState = .loading
        notice = nil
        let result = await service.getAiSettings()
        applyLoadResult(result)
    }

    /// Switches which provider's key to add. Clears any draft so a key is never sent to the wrong
    /// provider.
    public func selectProvider(_ provider: AiProvider) {
        guard !isSaving, !isRemoving, selectedProvider != provider else { return }
        selectedProvider = provider
        keyDraft = ""
        notice = nil
    }

    /// Receives strings from the system PasteButton.
    public func applyPastedKey(_ strings: [String]) {
        guard let first = strings.first else { return }
        let trimmed = first.trimmingCharacters(in: .whitespacesAndNewlines)
        guard !trimmed.isEmpty else { return }
        keyDraft = trimmed
        if notice?.kind == .error {
            notice = nil
        }
    }

    /// Sends the key with PUT /v1/settings/ai, then clears the draft whatever the outcome.
    @discardableResult
    public func checkAndSave() async -> Bool {
        guard !isSaving, !isRemoving else { return false }
        let key = trimmedKey
        guard !key.isEmpty else {
            notice = AiKeyNotice(
                kind: .error,
                title: AiKeyCopy.saveErrorTitle,
                message: "Paste or type your key first."
            )
            return false
        }
        let provider = selectedProvider
        isSaving = true
        notice = nil
        defer {
            keyDraft = ""
            isSaving = false
        }
        let body = UpdateAiSettingsBody(provider: provider, apiKey: key)
        let result = await service.updateAiSettings(body)
        switch result {
        case .success(let response):
            let status = AiKeyStatus(response)
            loadState = .loaded(status)
            if let savedProvider = response.provider, status.isPersonal {
                selectedProvider = savedProvider
            }
            notice = AiKeyNotice(
                kind: .success,
                title: AiKeyCopy.successTitle,
                message: AiKeyCopy.saveSuccessMessage(status)
            )
            return true
        case .failure(let error):
            notice = AiKeyNotice(
                kind: .error,
                title: AiKeyCopy.saveErrorTitle,
                message: AiKeyFailure(error).message
            )
            return false
        case .offline:
            notice = AiKeyNotice(
                kind: .error,
                title: AiKeyCopy.saveErrorTitle,
                message: AiKeyFailure.offline.message
            )
            return false
        }
    }

    public func dismissNotice() {
        notice = nil
    }

    public func requestRemoveKey() {
        guard canRemove else { return }
        isShowingRemoveConfirmation = true
    }

    public func cancelRemoveKey() {
        isShowingRemoveConfirmation = false
    }

    /// Deletes the personal key after confirmation, then reloads the new source.
    @discardableResult
    public func confirmRemoveKey() async -> Bool {
        guard isPersonalKeySet, !isRemoving, !isSaving else {
            isShowingRemoveConfirmation = false
            return false
        }
        isShowingRemoveConfirmation = false
        isRemoving = true
        notice = nil
        defer { isRemoving = false }
        let result = await service.deleteAiSettings()
        switch result {
        case .offline:
            notice = AiKeyNotice(
                kind: .error,
                title: AiKeyCopy.removeErrorTitle,
                message: AiKeyFailure.offline.message
            )
            return false
        case .failure(let error):
            notice = AiKeyNotice(
                kind: .error,
                title: AiKeyCopy.removeErrorTitle,
                message: AiKeyFailure(error).message
            )
            return false
        case .success:
            loadState = .loaded(.none)
            let refreshed = await service.getAiSettings()
            if case .success(let response) = refreshed {
                loadState = .loaded(AiKeyStatus(response))
            }
            let current = status ?? .none
            notice = AiKeyNotice(
                kind: .success,
                title: AiKeyCopy.removedTitle,
                message: current.removedMessage
            )
            return true
        }
    }

    private func applyLoadResult(_ result: APIResult<AiSettingsResponse>) {
        switch result {
        case .success(let response):
            let status = AiKeyStatus(response)
            loadState = .loaded(status)
            if let provider = response.provider, status.isPersonal {
                selectedProvider = provider
            }
        case .failure(let error):
            loadState = .error(AiKeyFailure(error))
        case .offline:
            loadState = .error(.offline)
        }
    }

    private static func defaultProvider(for state: AiKeyLoadState) -> AiProvider {
        if case .loaded(.personal(let provider, _)) = state, let provider {
            return provider
        }
        return .gemini
    }
}
