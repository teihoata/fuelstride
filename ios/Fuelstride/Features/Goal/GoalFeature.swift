import Foundation
import FuelstrideKit
import Observation

extension Notification.Name {
    /// Posted when the goal or the plan changes outside the tab that shows it.
    static let goalChanged = Notification.Name("nz.fuelstride.goalChanged")
}

/// What the Goal row and editor need, wherever they are opened from.
struct GoalFeature: Sendable {
    var goals: any OnboardingGoalService
    var current: @Sendable () -> AsyncStream<Loadable<GoalCurrentResponse>>
    var saved: @Sendable (Goal) async -> Void
    /// Plan generation, for the offer made after saving.
    var training: (any TrainServicing)?

    @MainActor
    static var live: GoalFeature {
        let service = LiveTrainingStack.shared.service
        return GoalFeature(
            goals: service.api,
            current: { service.training.currentGoal() },
            saved: { await service.training.goalChanged(to: $0) },
            training: service
        )
    }

    @MainActor
    func makeEditor() -> GoalEditorViewModel {
        GoalEditorViewModel(goals: goals, current: current) { goal in
            await saved(goal)
            NotificationCenter.default.post(name: .goalChanged, object: nil)
        }
    }
}

/// The one-line summary of the goal in use.
@MainActor
@Observable
final class GoalRowModel {
    enum State: Equatable {
        case loading
        case none
        case goal(Goal)
        case failed
    }

    private(set) var state = State.loading

    func load() async {
        for await update in GoalFeature.live.current() {
            switch update {
            case .loading, .refreshFailed:
                continue
            case .content(let response, _):
                state = response.goal.map(State.goal) ?? .none
            case .empty:
                state = .none
            case .error:
                state = .failed
            }
        }
    }

    static func subtitle(_ state: State) -> String {
        switch state {
        case .loading: "Loading your goal"
        case .none: "Add a goal"
        case .failed: "Couldn't load your goal. Tap to try again."
        case .goal(let goal):
            [goal.title, goal.targetDate.map(TrainingFormat.dateText)]
                .compactMap { $0 }
                .joined(separator: " · ")
        }
    }
}
