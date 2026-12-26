import Foundation
import FuelstrideKit

extension TodayViewModel {
    /// The refuel card for now, or nil once its window has passed or the person has eaten.
    var refuelCard: RefuelCard? {
        RefuelCard(guidance: refuelGuidance, now: now(), eatenAt: refuelMarks.eatenAt())
    }

    /// The person has eaten: the card steps down and stays down for this workout.
    func markRefuelEaten() {
        refuelMarks.markEaten(at: now())
        recomputeState()
    }

    /// Waits for the card's window to pass while Today is open, then lets it step down.
    func stepDownRefuel(after card: RefuelCard?) async {
        guard let card else { return }
        try? await Task.sleep(for: .seconds(max(card.eatBy.timeIntervalSince(now()), 0)))
        guard !Task.isCancelled else { return }
        recomputeState()
    }

    /// Like the shop, this never holds back or fails the screen.
    func consumeRefuel(_ stream: AsyncStream<Loadable<RefuelGuidance>>) async {
        for await update in stream {
            switch update {
            case .content(let guidance, _):
                refuelGuidance = guidance
            case .error(.api(let error)) where error.code == .notFound:
                refuelGuidance = nil
            case .loading, .empty, .error, .refreshFailed:
                continue
            }
            recomputeState()
        }
    }

    /// A health sync has put new workouts on the server. A first read still under way may have asked
    /// before they arrived, so the refresh then follows it.
    func trainingUploaded() async {
        if activeStreams > 0 {
            isRefreshDue = true
        } else {
            await refreshTraining()
        }
    }

    /// Reads what a new workout changes again, behind what is on screen: after a health sync, and
    /// when the person comes back to the app, as Garmin and Strava workouts reach the server first.
    func refreshTraining() async {
        // Coming back to the app during the first read adds nothing to it.
        guard let service, hasLoaded, activeStreams == 0 else { return }
        let today = TrainingFormat.todayLocalDate(now: now())
        await withTaskGroup(of: Void.self) { group in
            group.addTask {
                await self.consumeRefuel(service.refuel())
            }
            group.addTask {
                await self.consumeReview(service.weeklyReview(weekStart: nil))
            }
            group.addTask {
                let query = WorkoutListQuery(from: today, to: today)
                await self.refreshWorkouts(service.workouts(query: query))
            }
            group.addTask {
                await self.refreshPlan(service.activePlan())
            }
            group.addTask {
                await self.refreshDaily(service.daily(from: today, to: today))
            }
        }
    }

    private func refreshWorkouts(_ stream: AsyncStream<Loadable<WorkoutListResponse>>) async {
        await readAgain(stream) { workoutsState = $0 }
    }

    private func refreshPlan(_ stream: AsyncStream<Loadable<TrainingPlan>>) async {
        await readAgain(stream) { planState = $0 }
    }

    private func refreshDaily(_ stream: AsyncStream<Loadable<DailyResponse>>) async {
        await readAgain(stream) { dailyState = $0 }
    }

    /// Takes only fresh answers, so saved data and failures never replace what is shown.
    private func readAgain<Value: Sendable>(
        _ stream: AsyncStream<Loadable<Value>>,
        apply: (Loadable<Value>) -> Void
    ) async {
        for await update in stream {
            let isAnswer = switch update {
            case .content(_, let isStale): !isStale
            case .empty: true
            case .error(let error): error.isNotFound
            case .loading, .refreshFailed: false
            }
            guard isAnswer else { continue }
            apply(update)
            recomputeState()
        }
    }
}
