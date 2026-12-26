import Foundation
import FuelstrideKit
import Observation

/// Drives the Train root screen: active plan calendar, week strip, completed workouts,
/// trends and any pending training proposal.
@MainActor
@Observable
final class TrainViewModel {
    var state: TrainScreenState

    let service: (any TrainServicing)?
    let now: () -> Date
    var hasLoaded = false
    var activeStreams = 0
    var selectedDate = ""
    var planState: Loadable<TrainingPlan>?
    var workoutsState: Loadable<WorkoutListResponse>?
    var insightsState: Loadable<TrainingInsightsResponse>?
    var fitnessState: Loadable<FitnessTrendResponse>?
    var proposalsState: Loadable<ProposalListResponse>?
    var dailyState: Loadable<DailyResponse>?
    var statusOverrides: [String: PlannedWorkoutStatus] = [:]
    var refreshes = RefreshTracker()
    var updatingWorkoutId: String?
    var isStoppingPlan = false
    var actionError: String?
    var actionNotice: String?
    /// The day picker while a session is being moved.
    var movePicker: TrainMovePicker?
    /// The move just made, offered for undo on the session's card.
    var moved: TrainMove?
    /// Counts sessions marked done, so the hero field pulses once for each.
    var donePulse = 0

    init(service: any TrainServicing, now: @escaping () -> Date = { Date() }) {
        self.service = service
        self.now = now
        self.state = .loading
        self.selectedDate = TrainingFormat.todayLocalDate(now: now())
    }

    /// Why some of what is on screen is saved data that could not be refreshed.
    var refreshFailure: LoadError? {
        refreshes.failure
    }

    /// Stale preview content stands for a phone that is offline.
    init(previewState: TrainScreenState) {
        if case .content(_, true) = previewState {
            refreshes = RefreshTracker(failure: .offline)
        }
        self.service = nil
        self.now = { Date(timeIntervalSince1970: 1_797_719_600) }
        self.state = previewState
        self.selectedDate = "2026-12-21"
        self.hasLoaded = true
    }

    func loadIfNeeded() async {
        guard !hasLoaded, service != nil else { return }
        hasLoaded = true
        await reload()
    }

    func selectDay(_ id: String) {
        guard id != selectedDate else { return }
        selectedDate = id
        moved = nil
        recomputeState()
    }
}
