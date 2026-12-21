import Foundation
import Observation

/// Drives the AI consent step: what is sent, to whom, and a toggle per source.
@MainActor
@Observable
public final class AIConsentViewModel {
    public private(set) var sources: [SourceId] = []
    public private(set) var withheldSources: [SourceId] = []
    public private(set) var selectedSources: Set<SourceId> = []
    public private(set) var hasPrepared = false
    public private(set) var isLoading = false
    public private(set) var error: OnboardingError?
    public private(set) var validationMessage: String?

    @ObservationIgnored private let account: any OnboardingAccountService
    @ObservationIgnored private let store: any OnboardingProgressStore
    @ObservationIgnored private let initialProgress: OnboardingProgress

    public init(
        account: any OnboardingAccountService,
        store: any OnboardingProgressStore,
        initialProgress: OnboardingProgress = OnboardingProgress()
    ) {
        self.account = account
        self.store = store
        self.initialProgress = initialProgress
    }

    /// The error text for a banner, if any.
    public var errorMessage: String? {
        error?.message
    }

    /// The sources offered for AI, in display order.
    public static func candidateSources(for progress: OnboardingProgress) -> [SourceId] {
        var ordered: [SourceId] = [.appleHealth]
        let providers = progress.availableProviders + progress.connectedProviders
        for provider in CloudProviderCatalog.providers
            where providers.contains(provider) && !ordered.contains(provider) {
            ordered.append(provider)
        }
        if !progress.importedFileNames.isEmpty && !ordered.contains(.fileImport) {
            ordered.append(.fileImport)
        }
        return ordered.filter { $0 != .strava }
    }

    /// Sources that are shown but never sent to AI, such as Strava.
    public static func withheldSources(for progress: OnboardingProgress) -> [SourceId] {
        let providers = progress.availableProviders + progress.connectedProviders
        return providers.contains(.strava) ? [.strava] : []
    }

    /// Reads the latest connected sources and restores the person's toggles.
    public func prepare() {
        let progress = store.load() ?? initialProgress
        let candidates = Self.candidateSources(for: progress)
        let stored = progress.aiConsent.selectedSources.filter { candidates.contains($0) }
        if !hasPrepared {
            selectedSources = stored.isEmpty ? Set(candidates) : Set(stored)
            hasPrepared = true
        } else {
            let newlyAvailable = Set(candidates).subtracting(sources)
            selectedSources.formUnion(newlyAvailable)
        }
        sources = candidates
        withheldSources = Self.withheldSources(for: progress)
        persistSelection()
    }

    /// Whether a source's toggle is on.
    public func isSelected(_ source: SourceId) -> Bool {
        selectedSources.contains(source)
    }

    /// Turns a source's toggle on or off.
    public func setSource(_ source: SourceId, isOn: Bool) {
        guard sources.contains(source) else { return }
        if isOn {
            selectedSources.insert(source)
        } else {
            selectedSources.remove(source)
        }
        validationMessage = nil
        persistSelection()
    }

    /// Turns AI on for the selected sources and moves on. Returns true on success.
    public func allowAI() async -> Bool {
        guard !isLoading else { return false }
        if !hasPrepared {
            prepare()
        }
        error = nil
        validationMessage = nil
        let ordered = sources.filter { selectedSources.contains($0) }
        guard !ordered.isEmpty else {
            validationMessage = "Choose at least one source, or choose Not now."
            return false
        }
        isLoading = true
        defer { isLoading = false }
        let result = await account.updateConsent(
            UpdateConsentBody(aiProcessing: true, aiSources: ordered)
        )
        switch result {
        case .success:
            persistDecision(selected: ordered, decision: .allowed)
            return true
        case .failure(let apiError):
            error = .api(apiError.code)
            return false
        case .offline:
            error = .offline
            return false
        }
    }

    /// Clearly leaves AI features off and moves on. Returns true on success.
    public func notNow() async -> Bool {
        guard !isLoading else { return false }
        if !hasPrepared {
            prepare()
        }
        error = nil
        validationMessage = nil
        isLoading = true
        defer { isLoading = false }
        let result = await account.updateConsent(
            UpdateConsentBody(aiProcessing: false, aiSources: [])
        )
        switch result {
        case .success:
            persistDecision(selected: [], decision: .notNow)
            selectedSources = []
            return true
        case .failure(let apiError):
            error = .api(apiError.code)
            return false
        case .offline:
            error = .offline
            return false
        }
    }

    private func persistSelection() {
        let ordered = sources.filter { selectedSources.contains($0) }
        _ = persistOnboardingProgress(store: store, fallback: initialProgress) { progress in
            progress.aiConsent.selectedSources = ordered
        }
    }

    private func persistDecision(selected: [SourceId], decision: AIConsentDecision) {
        _ = persistOnboardingProgress(store: store, fallback: initialProgress) { progress in
            progress.aiConsent = AIConsentDraft(selectedSources: selected, decision: decision)
            progress.currentStep = .firstSync
        }
    }
}
