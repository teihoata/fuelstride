import Foundation
import FuelstrideKit
import Observation

/// Loads one planned workout from the active plan for its detail screen.
@MainActor
@Observable
final class PlannedWorkoutDetailViewModel {
    private(set) var state: PlannedWorkoutDetailState

    let workoutId: String
    let service: (any TrainServicing)?
    var hasLoaded = false

    init(workoutId: String, service: any TrainServicing) {
        self.workoutId = workoutId
        self.service = service
        self.state = .loading
    }

    init(previewState: PlannedWorkoutDetailState) {
        self.workoutId = ""
        self.service = nil
        self.state = previewState
        self.hasLoaded = true
    }

    func loadIfNeeded() async {
        guard !hasLoaded, service != nil else { return }
        hasLoaded = true
        await reload()
    }

    func reload() async {
        guard let service else { return }
        state = .loading
        var settled = false
        for await update in service.activePlan() {
            if case .loading = update { continue }
            settled = true
            apply(update)
        }
        if !settled {
            state = .empty
        }
    }

    private func apply(_ update: Loadable<TrainingPlan>) {
        switch update {
        case .loading, .refreshFailed:
            break
        case .empty:
            state = .empty
        case .error(let error):
            state = error.isNotFound ? .empty : .error(error)
        case .content(let plan, _):
            let all = plan.weeks.flatMap(\.days)
            guard let planned = all.first(where: { $0.id == workoutId }) else {
                state = .empty
                return
            }
            state = .content(makeContent(planned))
        }
    }

    private func makeContent(_ planned: PlannedWorkout) -> PlannedWorkoutDetailContent {
        let summary = [
            TrainingFormat.sportLabel(planned.sport),
            TrainingFormat.durationMinutesText(minutes: planned.durationMin),
            TrainingFormat.intensityLabel(planned.intensity)
        ].joined(separator: " · ")
        let steps = planned.steps.enumerated().map { index, step in
            PlannedStepRow(
                id: index,
                title: step.description,
                detail: stepDetail(step)
            )
        }
        return PlannedWorkoutDetailContent(
            id: planned.id,
            title: planned.title,
            dateText: TrainingFormat.dateText(planned.date),
            summaryText: summary,
            purpose: planned.purpose,
            intensityLabel: TrainingFormat.intensityLabel(planned.intensity),
            statusLabel: TrainingFormat.plannedStatusLabel(planned.status),
            steps: steps,
            distanceM: WorkoutHero.plannedDistanceM(steps: planned.steps),
            durationMinutes: planned.durationMin,
            intensity: planned.intensity
        )
    }

    private func stepDetail(_ step: WorkoutStep) -> String {
        var parts: [String] = []
        if let repeats = step.repeats, repeats > 0 {
            parts.append("\(repeats) ×")
        }
        if let durationMin = step.durationMin {
            parts.append(TrainingFormat.durationMinutesText(minutes: durationMin))
        }
        if let distanceM = step.distanceM {
            parts.append(TrainingFormat.distanceText(meters: distanceM))
        }
        if let target = step.target, !target.isEmpty {
            parts.append("Target \(target)")
        }
        return parts.joined(separator: " · ")
    }
}
