import Foundation
import Observation

/// Drives the first-plan offer: generate it, skip for later, or retry a failure.
@MainActor
@Observable
public final class FirstPlanViewModel {
    public private(set) var goalId: String?
    public private(set) var goalTitle: String?
    public private(set) var isLoading = false
    public private(set) var error: OnboardingError?
    public private(set) var outcome: FirstPlanOutcome?

    @ObservationIgnored private let goals: any OnboardingGoalService
    @ObservationIgnored private let store: any OnboardingProgressStore
    @ObservationIgnored private let initialProgress: OnboardingProgress

    public init(
        goals: any OnboardingGoalService,
        store: any OnboardingProgressStore,
        initialProgress: OnboardingProgress = OnboardingProgress()
    ) {
        self.goals = goals
        self.store = store
        self.initialProgress = initialProgress
    }

    /// The error text for a banner, if any.
    public var errorMessage: String? {
        error?.message
    }

    /// Loads the saved goal and any earlier outcome for a resumed session.
    public func prepare() {
        let latest = store.load() ?? initialProgress
        goalId = latest.goalId
        goalTitle = latest.goalTitle
        outcome = latest.firstPlan
        if latest.firstPlan == nil {
            error = nil
        }
    }

    /// Queues the first plan for the saved goal. Returns true when accepted.
    public func generate() async -> Bool {
        guard !isLoading else { return false }
        prepare()
        error = nil
        guard let goalId else {
            error = .custom("Add a goal before generating a plan.")
            return false
        }
        isLoading = true
        defer { isLoading = false }
        let result = await goals.generateTrainingPlan(goalId: goalId)
        switch result {
        case .success(let accepted):
            let requested = FirstPlanOutcome.requested(jobId: accepted.jobId)
            outcome = requested
            persist(outcome: requested)
            return true
        case .failure(let apiError):
            error = .api(apiError.code)
            return false
        case .offline:
            error = .offline
            return false
        }
    }

    /// Leaves plan generation for later. Returns true when saved.
    public func skip() -> Bool {
        guard !isLoading else { return false }
        error = nil
        outcome = .skipped
        persist(outcome: .skipped)
        return true
    }

    private func persist(outcome: FirstPlanOutcome) {
        _ = persistOnboardingProgress(store: store, fallback: initialProgress) { progress in
            progress.firstPlan = outcome
        }
    }
}
