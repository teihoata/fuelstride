import Foundation
import Observation

/// The states of the first sync step.
public enum FirstSyncState: Equatable, Sendable {
    case idle
    case running(FirstSyncProgress)
    case succeeded(FirstSyncSummary)
    case failed(OnboardingError)
}

/// Drives the first sync step: progress, success summary, failure and retry.
@MainActor
@Observable
public final class FirstSyncViewModel {
    public private(set) var state: FirstSyncState = .idle

    @ObservationIgnored private let runner: any OnboardingFirstSyncRunning
    @ObservationIgnored private let store: any OnboardingProgressStore
    @ObservationIgnored private let initialProgress: OnboardingProgress

    public init(
        runner: any OnboardingFirstSyncRunning,
        store: any OnboardingProgressStore,
        initialProgress: OnboardingProgress = OnboardingProgress()
    ) {
        self.runner = runner
        self.store = store
        self.initialProgress = initialProgress
    }

    /// Whether a run is in progress.
    public var isRunning: Bool {
        if case .running = state { return true }
        return false
    }

    /// The current progress update while running.
    public var progress: FirstSyncProgress? {
        if case .running(let update) = state { return update }
        return nil
    }

    /// The summary after a successful run.
    public var summary: FirstSyncSummary? {
        if case .succeeded(let summary) = state { return summary }
        return nil
    }

    /// The error text when the run failed.
    public var errorMessage: String? {
        if case .failed(let error) = state { return error.message }
        return nil
    }

    /// Starts or retries the first sync.
    public func start() async {
        guard !isRunning else { return }
        state = .running(FirstSyncProgress(
            stage: "starting",
            detail: "Getting things ready",
            fraction: 0.05
        ))
        let latest = store.load() ?? initialProgress
        let context = FirstSyncContext(
            healthPermission: latest.healthPermission,
            connectedProviders: latest.connectedProviders,
            aiProcessing: latest.aiConsent.decision == .allowed
        )
        let result = await runner.run(context: context) { [weak self] update in
            await self?.receive(update)
        }
        switch result {
        case .success(let summary):
            state = .succeeded(summary)
        case .failure(let runError):
            state = .failed(runError.onboardingError)
        }
    }

    /// Moves on to the first plan offer after a successful run.
    public func continueToPlan() -> Bool {
        guard case .succeeded = state else { return false }
        persistNextStep()
        return true
    }

    /// Moves on without finishing a sync.
    public func skip() -> Bool {
        guard !isRunning else { return false }
        persistNextStep()
        return true
    }

    private func receive(_ update: FirstSyncProgress) {
        guard isRunning else { return }
        state = .running(update)
    }

    private func persistNextStep() {
        _ = persistOnboardingProgress(store: store, fallback: initialProgress) { progress in
            progress.currentStep = .firstPlan
        }
    }
}
