import Foundation
import FuelstrideKit

extension TrainViewModel {
    func markDone(_ workoutId: String) async {
        await update(workoutId, to: .done)
    }

    func skip(_ workoutId: String) async {
        await update(workoutId, to: .skipped)
    }

    private func update(_ workoutId: String, to status: PlannedWorkoutStatus) async {
        guard let service,
              updatingWorkoutId == nil,
              case .content(let plan, _)? = planState,
              plan.weeks.flatMap(\.days).contains(where: { $0.id == workoutId })
        else {
            return
        }
        actionError = nil
        actionNotice = nil
        updatingWorkoutId = workoutId
        let result = await service.updatePlannedWorkout(
            planId: plan.id,
            workoutId: workoutId,
            body: UpdatePlannedWorkoutBody(status: status)
        )
        updatingWorkoutId = nil
        switch result {
        case .success:
            apply(status, to: workoutId)
        case .offline:
            apply(status, to: workoutId)
            actionNotice = "Saved. This update will sync when you're back online."
        case .failure(let error):
            actionError = "Could not update the workout: \(error.message)"
            recomputeState()
        }
    }

    private func apply(_ status: PlannedWorkoutStatus, to workoutId: String) {
        statusOverrides[workoutId] = status
        if status == .done {
            donePulse += 1
        }
        recomputeState()
    }
}
