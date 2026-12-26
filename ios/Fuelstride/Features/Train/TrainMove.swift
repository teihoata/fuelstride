import FuelstrideDesign
import FuelstrideKit
import SwiftUI

/// The day picker for moving one session, which is on `from`.
struct TrainMovePicker: Equatable, Identifiable {
    enum Phase: Equatable {
        case loading
        /// The days allowed; `unavailable` says why there is none.
        case choose(dates: [String], unavailable: String?)
        case failed(String)
    }

    let workoutId: String
    let title: String
    let from: String
    var phase = Phase.loading
    var movingTo: String?
    var error: String?

    var id: String { workoutId }
}

/// A session just moved from `from`; `to` is where it is now.
struct TrainMove: Equatable {
    let workoutId: String
    let from: String
    let to: String
    var isUndoing = false
}

extension TrainViewModel {
    /// A weekday and date, as in "Thursday 24/12/2026".
    static func dayText(_ localDate: String) -> String {
        "\(TrainDates.weekdayName(localDate)) \(TrainingFormat.dateText(localDate))"
    }

    /// Opens the day picker and asks the server which days the session may move to.
    func openMove(_ workoutId: String) async {
        guard let service,
              case .content(let plan, _)? = planState,
              let workout = plan.weeks.flatMap(\.days).first(where: { $0.id == workoutId })
        else {
            return
        }
        actionError = nil
        actionNotice = nil
        moved = nil
        var picker = TrainMovePicker(workoutId: workoutId, title: workout.title, from: workout.date)
        movePicker = picker
        let result = await service.moveOptions(planId: plan.id, workoutId: workoutId)
        // The sheet may have been closed, or opened for another session, while this was loading.
        guard movePicker?.workoutId == workoutId else { return }
        switch result {
        case .success(let options):
            picker.phase = .choose(dates: options.dates, unavailable: options.message)
        case .offline:
            picker.phase = .failed(stillThere(workout.date, "no connection to Fuelstride"))
        case .failure(let error):
            picker.phase = .failed(stillThere(workout.date, error.message))
        }
        movePicker = picker
    }

    func closeMove() {
        guard movePicker?.movingTo == nil else { return }
        movePicker = nil
    }

    /// Moves the session in the picker. Unlike Done and Skip it is never saved for later.
    func move(to date: String) async {
        guard let service,
              var picker = movePicker, picker.movingTo == nil,
              case .content(let plan, _)? = planState
        else {
            return
        }
        picker.movingTo = date
        picker.error = nil
        movePicker = picker
        let result = await service.movePlannedWorkout(planId: plan.id, workoutId: picker.workoutId, date: date)
        picker.movingTo = nil
        switch result {
        case .success(let workout):
            movePicker = nil
            apply(workout, on: date, in: plan)
            if workout.status == .planned {
                moved = TrainMove(workoutId: workout.id, from: picker.from, to: date)
            } else {
                actionNotice = "Moved to today and marked done: today's training matches it."
            }
        case .offline:
            picker.error = stillThere(picker.from, "no connection to Fuelstride")
            movePicker = picker
        case .failure(let error):
            picker.error = stillThere(picker.from, error.message)
            movePicker = picker
        }
    }

    func undoMove() async {
        guard let service,
              var move = moved, !move.isUndoing,
              case .content(let plan, _)? = planState
        else {
            return
        }
        actionError = nil
        actionNotice = nil
        move.isUndoing = true
        moved = move
        let result = await service.movePlannedWorkout(planId: plan.id, workoutId: move.workoutId, date: move.from)
        move.isUndoing = false
        let reason: String
        switch result {
        case .success(let workout):
            moved = nil
            apply(workout, on: move.from, in: plan)
            return
        case .offline:
            reason = "no connection to Fuelstride"
        case .failure(let error):
            reason = error.message
        }
        moved = move
        actionError = "Couldn't undo: \(TodayRules.sentence(reason)) It's still on \(Self.dayText(move.to))."
    }

    private func stillThere(_ date: String, _ reason: String) -> String {
        "Couldn't move it: \(TodayRules.sentence(reason)) It's still on \(Self.dayText(date))."
    }

    /// Shows the moved session on its new day, and tells the other tabs the plan changed.
    private func apply(_ workout: PlannedWorkout, on date: String, in plan: TrainingPlan) {
        planState = .content(plan.replacing(workout), isStale: false)
        selectedDate = date
        recomputeState()
        NotificationCenter.default.post(name: AppServices.planChanged, object: nil)
    }
}

/// Only the days the server allows, and what moving changes.
struct TrainMoveSheet: View {
    let model: TrainViewModel

    var body: some View {
        Sheet("Move this session", onClose: model.closeMove) {
            if let picker = model.movePicker {
                Text(picker.title, role: .titleLarge)
                    .fixedSize(horizontal: false, vertical: true)
                Text("Now on \(TrainViewModel.dayText(picker.from))", role: .bodyLarge, colorRole: .onSurfaceVariant)
                    .fixedSize(horizontal: false, vertical: true)
                choices(picker)
            }
        }
    }

    @ViewBuilder
    private func choices(_ picker: TrainMovePicker) -> some View {
        switch picker.phase {
        case .loading:
            Skeleton(height: 120, label: "Loading the days you can move it to")
        case .failed(let message):
            problem(message)
            Button("Try again", variant: .filled) {
                Task { await model.openMove(picker.workoutId) }
            }
        case .choose(let dates, let unavailable):
            if dates.isEmpty {
                problem(unavailable ?? "No other day is free for this session.")
            } else {
                Text("Fuel targets change on both days.", role: .bodyLarge, colorRole: .onSurfaceVariant)
                    .fixedSize(horizontal: false, vertical: true)
                if let error = picker.error {
                    problem(error)
                }
                ForEach(dates, id: \.self) { date in
                    Button(
                        date == picker.movingTo ? "Moving…" : TrainViewModel.dayText(date),
                        variant: .tonal,
                        fillsWidth: true
                    ) {
                        Task { await model.move(to: date) }
                    }
                    .disabled(picker.movingTo != nil)
                }
            }
        }
    }

    private func problem(_ text: String) -> some View {
        Text(text, role: .bodyLarge)
            .fixedSize(horizontal: false, vertical: true)
    }
}

/// Under a session just moved: where it came from, what changed, and undo.
struct TrainMovedNote: View {
    let model: TrainViewModel
    let moved: TrainMove

    var body: some View {
        VStack(alignment: .leading, spacing: GeneratedTokens.Spacing.xs) {
            Text(
                "Moved from \(TrainViewModel.dayText(moved.from)). Fuel targets for both days have changed.",
                role: .bodyLarge,
                colorRole: .onSurfaceVariant
            )
            .fixedSize(horizontal: false, vertical: true)
            Button("Undo move", variant: .text) {
                Task { await model.undoMove() }
            }
            .disabled(moved.isUndoing)
        }
    }
}
