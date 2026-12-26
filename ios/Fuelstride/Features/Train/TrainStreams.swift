import Foundation
import FuelstrideKit

extension TrainViewModel {
    func reload() async {
        guard let service else { return }
        state = .loading
        planState = nil
        workoutsState = nil
        insightsState = nil
        fitnessState = nil
        proposalsState = nil
        dailyState = nil
        statusOverrides = [:]
        refreshes = RefreshTracker()
        updatingWorkoutId = nil
        actionError = nil
        actionNotice = nil
        movePicker = nil
        moved = nil
        activeStreams = 6
        let today = TrainingFormat.todayLocalDate(now: now())
        selectedDate = today
        // Six weeks of fitness and fatigue; a year of daily summaries for the longest trend range.
        let fitnessFrom = TrainingFormat.addDays(-41, to: today)
        let fromDate = TrainingFormat.addDays(1 - TrendRange.year.days, to: today)
        await withTaskGroup(of: Void.self) { group in
            group.addTask {
                await self.consumePlan(service.activePlan())
            }
            group.addTask {
                let query = WorkoutListQuery(limit: 50)
                await self.consumeWorkouts(service.workouts(query: query))
            }
            group.addTask {
                await self.consumeInsights(service.insights())
            }
            group.addTask {
                let query = ProposalListQuery(limit: 20, kind: .trainingPlan, status: .pending)
                await self.consumeProposals(service.proposals(query: query))
            }
            group.addTask {
                await self.consumeFitness(service.fitnessTrend(from: fitnessFrom, to: today))
            }
            group.addTask {
                await self.consumeDaily(service.daily(from: fromDate, to: today))
            }
        }
        recomputeState()
    }

    private func consumePlan(_ stream: AsyncStream<Loadable<TrainingPlan>>) async {
        for await update in stream {
            if case .loading = update { continue }
            if refreshes.record("plan", update) { continue }
            planState = update
            recomputeState()
        }
        finishStream()
    }

    private func consumeWorkouts(_ stream: AsyncStream<Loadable<WorkoutListResponse>>) async {
        for await update in stream {
            if case .loading = update { continue }
            if refreshes.record("workouts", update) { continue }
            workoutsState = update
            recomputeState()
        }
        finishStream()
    }

    private func consumeInsights(_ stream: AsyncStream<Loadable<TrainingInsightsResponse>>) async {
        for await update in stream {
            if case .loading = update { continue }
            if refreshes.record("insights", update) { continue }
            insightsState = update
            recomputeState()
        }
        finishStream()
    }

    private func consumeFitness(_ stream: AsyncStream<Loadable<FitnessTrendResponse>>) async {
        for await update in stream {
            if case .loading = update { continue }
            if refreshes.record("fitness", update) { continue }
            fitnessState = update
            recomputeState()
        }
        finishStream()
    }

    private func consumeProposals(_ stream: AsyncStream<Loadable<ProposalListResponse>>) async {
        for await update in stream {
            if case .loading = update { continue }
            if refreshes.record("proposals", update) { continue }
            proposalsState = update
            recomputeState()
        }
        finishStream()
    }

    private func consumeDaily(_ stream: AsyncStream<Loadable<DailyResponse>>) async {
        for await update in stream {
            if case .loading = update { continue }
            if refreshes.record("daily", update) { continue }
            dailyState = update
            recomputeState()
        }
        finishStream()
    }

    private func finishStream() {
        activeStreams = max(0, activeStreams - 1)
        recomputeState()
    }
}
