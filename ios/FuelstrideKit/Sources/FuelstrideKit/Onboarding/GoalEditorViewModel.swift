import Foundation
import Observation

/// Seeing and changing the goal after onboarding, around the same form onboarding fills in.
@MainActor
@Observable
public final class GoalEditorViewModel {
    public enum Phase: Equatable, Sendable {
        case loading
        /// The form. `isAdding` when the account has no active goal.
        case form(isAdding: Bool)
        case saved(Goal)
        case failed(LoadError)
    }

    public let form: GoalViewModel
    public private(set) var phase: Phase = .loading
    /// Why the goal on screen is the saved copy and cannot be changed now.
    public private(set) var blocked: LoadError?
    /// True once the server has answered, so a change is made to what it holds.
    public private(set) var canSave = false

    @ObservationIgnored private let current: @Sendable () -> AsyncStream<Loadable<GoalCurrentResponse>>
    @ObservationIgnored private let onSaved: @MainActor (Goal) async -> Void

    public init(
        goals: any OnboardingGoalService,
        current: @escaping @Sendable () -> AsyncStream<Loadable<GoalCurrentResponse>>,
        onSaved: @escaping @MainActor (Goal) async -> Void = { _ in },
        now: @escaping @Sendable () -> Date = { Date() }
    ) {
        self.form = GoalViewModel(goals: goals, store: InMemoryOnboardingProgressStore(), now: now)
        self.current = current
        self.onSaved = onSaved
    }

    public func load() async {
        phase = .loading
        blocked = nil
        canSave = false
        var shown: Goal?
        for await update in current() {
            switch update {
            case .loading:
                continue
            case .content(let response, let isStale):
                // Filled once per distinct answer, so a refresh never undoes typing.
                if let goal = response.goal, goal != shown {
                    form.show(goal)
                    shown = goal
                }
                phase = .form(isAdding: response.goal == nil)
                canSave = !isStale
            case .empty:
                phase = .form(isAdding: true)
                canSave = true
            case .error(let error):
                phase = .failed(error)
            case .refreshFailed(let error):
                blocked = error
                canSave = false
            }
        }
    }

    public func save() async {
        guard canSave, let goal = await form.save() else { return }
        await onSaved(goal)
        phase = .saved(goal)
    }
}
