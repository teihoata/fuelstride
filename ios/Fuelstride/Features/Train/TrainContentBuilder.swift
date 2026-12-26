import Foundation
import FuelstrideKit

extension TrainViewModel {
    func recomputeState() {
        if hasVisibleContent {
            state = .content(buildContent(), isStale: isAnyStale)
        } else if activeStreams > 0 {
            state = .loading
        } else if let error = resolvedError {
            state = .error(error)
        } else {
            state = .empty
        }
    }

    private var hasVisibleContent: Bool {
        if case .content(let plan, _)? = planState, !plan.weeks.isEmpty {
            return true
        }
        if case .content(let page, _)? = workoutsState, !page.items.isEmpty {
            return true
        }
        if case .content(let response, _)? = insightsState, !response.weeks.isEmpty {
            return true
        }
        if case .content(let page, _)? = proposalsState,
           page.items.contains(where: { $0.status == .pending }) {
            return true
        }
        if case .content(let daily, _)? = dailyState, !daily.days.isEmpty {
            return true
        }
        return false
    }

    private var isAnyStale: Bool {
        isStale(planState) || isStale(workoutsState) || isStale(insightsState)
            || isStale(proposalsState) || isStale(dailyState) || isStale(fitnessState)
    }

    private var resolvedError: LoadError? {
        let errors: [LoadError?] = [
            loadError(planState), loadError(workoutsState), loadError(insightsState),
            loadError(proposalsState), loadError(dailyState), loadError(fitnessState)
        ]
        if errors.contains(where: { $0 == .offline }) {
            return .offline
        }
        return errors.compactMap { $0 }.first { !$0.isNotFound }
    }

    private func isStale<Value: Sendable>(_ state: Loadable<Value>?) -> Bool {
        if case .content(_, let stale)? = state {
            return stale
        }
        return false
    }

    private func loadError<Value: Sendable>(_ state: Loadable<Value>?) -> LoadError? {
        if case .error(let error)? = state {
            return error
        }
        return nil
    }

    private func buildContent() -> TrainContent {
        let today = TrainingFormat.todayLocalDate(now: now())
        let selected = selectedDate.isEmpty ? today : selectedDate
        let plan = planContent
        let weeks = buildPlanWeeks(plan)
        let selectedRows = weeks.flatMap(\.days).filter { $0.date == selected }
        let message: String?
        if selectedRows.isEmpty {
            message = plan == nil
                ? "No plan yet. Generate one to see your week."
                : "Rest day — no session planned."
        } else {
            message = nil
        }
        let workouts = workoutsContent?.items ?? []
        let history = buildHistory(workouts)
        let pending = pendingProposals()
        var content = TrainContent(
            today: today,
            selectedDate: selected,
            selectedDateText: TrainingFormat.dateText(selected),
            weekDays: buildWeekDays(today: today, plan: plan),
            selectedPlanned: selectedRows,
            selectedDayMessage: message,
            planWeeks: weeks,
            hasPlan: plan != nil,
            history: history,
            historyMessage: history.isEmpty ? "No completed workouts yet." : nil,
            trends: buildTrends(workouts: workouts),
            pendingProposal: pending.first,
            pendingProposalCount: pending.count,
            generateButtonTitle: plan == nil ? "Generate a plan" : "Regenerate plan"
        )
        fillHero(&content, plan: plan, today: today)
        content.proposalFootnote = proposalFootnote(pending, current: plan)
        content.planId = plan?.id
        return content
    }

    private func fillHero(_ content: inout TrainContent, plan: TrainingPlan?, today: String) {
        let week = plan.flatMap { TrainWeek.current(of: $0, today: today) }
        if let plan, let week {
            content.heroEyebrow = TrainWeek.eyebrow(index: week.index, count: plan.weeks.count, today: today)
            content.heroStatement = TrainWeek.statement(index: week.index, focus: week.focus)
        } else {
            content.heroEyebrow = "This week"
            content.heroStatement = "No plan yet. Build one."
        }
        var loads: [String: Double] = [:]
        if case .content(let daily, _)? = dailyState {
            for day in daily.days {
                loads[day.date] = day.load
            }
        }
        if let plan, let last = TrainWeek.finishedOn(plan, today: today) {
            content.heroEyebrow = "Finished \(TrainingFormat.dateText(last))"
            content.heroStatement = "Plan done. Build the next."
        }
        content.skyline = TrainSkyline.days(
            today: today,
            plan: plan,
            dailyLoads: loads,
            statuses: statusOverrides
        )
    }

    private func proposalFootnote(_ pending: [Proposal], current: TrainingPlan?) -> String? {
        guard let first = pending.first else { return nil }
        var parts: [String] = []
        if let proposed = try? StrictJSONDecoder().decode(TrainingPlan.self, from: first.payload) {
            parts.append(PlanComparison.footnote(PlanComparison.weeks(current: current, proposed: proposed)))
        }
        if pending.count > 1 {
            parts.append("\(pending.count - 1) more waiting")
        }
        return parts.isEmpty ? nil : parts.joined(separator: " · ")
    }

    private var planContent: TrainingPlan? {
        if case .content(let plan, _)? = planState {
            return plan
        }
        return nil
    }

    private var workoutsContent: WorkoutListResponse? {
        if case .content(let page, _)? = workoutsState {
            return page
        }
        return nil
    }

    private func effectiveStatus(_ workout: PlannedWorkout) -> PlannedWorkoutStatus {
        statusOverrides[workout.id] ?? workout.status
    }

    private func buildPlanWeeks(_ plan: TrainingPlan?) -> [TrainPlanWeek] {
        guard let plan else { return [] }
        return plan.weeks.map { week in
            TrainPlanWeek(
                id: week.index,
                title: "Week \(week.index) · \(week.focus)",
                loadText: "Planned load \(TrainingFormat.number(week.plannedLoad))",
                days: week.days.map(plannedRow)
            )
        }
    }

    private func plannedRow(_ planned: PlannedWorkout) -> TrainPlannedRow {
        let detail = [
            TrainingFormat.sportLabel(planned.sport),
            TrainingFormat.durationMinutesText(minutes: planned.durationMin),
            TrainingFormat.intensityLabel(planned.intensity)
        ].joined(separator: " · ")
        return TrainPlannedRow(
            id: planned.id,
            date: planned.date,
            dateText: TrainingFormat.dateText(planned.date),
            title: planned.title,
            detail: detail,
            statusLabel: TrainingFormat.plannedStatusLabel(effectiveStatus(planned)),
            status: effectiveStatus(planned),
            purpose: planned.purpose,
            durationMinutes: planned.durationMin,
            intensity: planned.intensity
        )
    }

    private func buildWeekDays(today: String, plan: TrainingPlan?) -> [WeekDay] {
        let allPlanned = plan?.weeks.flatMap(\.days) ?? []
        return TrainingFormat.weekDates(containing: today).map { date in
            let sessions = allPlanned.filter { $0.date == date }
            let statuses = sessions.map(effectiveStatus)
            let marker: WeekDayMarker
            if statuses.contains(.planned) {
                marker = .planned
            } else if statuses.contains(.done) {
                marker = .done
            } else if !statuses.isEmpty && statuses.allSatisfy({ $0 == .skipped || $0 == .moved }) {
                marker = statuses.contains(.skipped) ? .skipped : .none
            } else if plan != nil {
                marker = .rest
            } else {
                marker = .none
            }
            return WeekDay(
                id: date,
                weekday: TrainingFormat.weekdayShort(date),
                dayNumber: TrainingFormat.dayNumber(date),
                isToday: date == today,
                marker: marker
            )
        }
    }

    private func buildHistory(_ workouts: [Workout]) -> [TrainWorkoutRow] {
        workouts
            .sorted { $0.startTime > $1.startTime }
            .map { workout in
                var titleParts = [TrainingFormat.sportLabel(workout.sport)]
                if let distance = workout.distanceM {
                    titleParts.append(TrainingFormat.distanceText(meters: distance))
                }
                var detailParts: [String] = []
                if let date = TrainingFormat.localDate(fromISO: workout.startTime) {
                    detailParts.append(TrainingFormat.dateText(date))
                }
                detailParts.append(TrainingFormat.durationText(seconds: workout.durationS))
                if let avgHr = workout.avgHr {
                    detailParts.append("avg \(TrainingFormat.number(avgHr)) bpm")
                }
                return TrainWorkoutRow(
                    id: workout.id,
                    title: titleParts.joined(separator: " · "),
                    detail: detailParts.joined(separator: " · "),
                    sourceAttribution: TrainingFormat.attribution(for: workout),
                    sport: workout.sport,
                    headline: workout.distanceM.map { TrainingFormat.distanceText(meters: $0) }
                        ?? TrainingFormat.durationText(seconds: workout.durationS)
                )
            }
    }

    private func buildTrends(workouts: [Workout]) -> TrainTrends {
        let loadPoints: [TrendPoint]
        var averageText: String?
        if case .content(let response, _)? = insightsState {
            loadPoints = response.weeks
                .sorted { $0.weekStart < $1.weekStart }
                .map { TrendPoint(label: TrainingFormat.dateText($0.weekStart), value: $0.load) }
            averageText = "Average weekly load \(TrainingFormat.number(response.averageWeeklyLoad))"
        } else {
            loadPoints = []
        }
        var days: [DailySummary] = []
        var daysUnavailable = false
        switch dailyState {
        case .content(let daily, _)?: days = daily.days
        case .error?: daysUnavailable = true
        default: break
        }
        var fitnessDays: [FitnessTrendDay] = []
        var fitnessMessage = TrainTrends.empty.fitnessMessage
        switch fitnessState {
        case .content(let response, _)?: fitnessDays = response.days
        case .error?: fitnessMessage = Self.trendUnavailable
        default: break
        }
        // Nothing but zeros is an account with no training, not a trend to draw.
        if !fitnessDays.contains(where: { $0.fitness > 0 }) { fitnessDays = [] }
        let volume = buildVolume(workouts: workouts, hasOlder: workoutsContent?.nextCursor != nil)
        return TrainTrends(
            loadPoints: loadPoints.contains { $0.value > 0 } ? loadPoints : [],
            fitnessPoints: fitnessDays.map {
                TrendPoint(label: TrainingFormat.dateText($0.date), value: $0.fitness)
            },
            fatiguePoints: fitnessDays.map {
                TrendPoint(label: TrainingFormat.dateText($0.date), value: $0.fatigue)
            },
            volumePoints: volume.points,
            averageWeeklyLoadText: averageText,
            volumeUnit: volume.unit,
            formText: fitnessDays.last.map { FitnessText.form($0.form) },
            fitnessMessage: fitnessMessage,
            days: days,
            today: TrainingFormat.todayLocalDate(now: now()),
            daysUnavailable: daysUnavailable
        )
    }

    static let trendUnavailable = "Couldn't load this trend. Pull down to try again."

    private func buildVolume(workouts: [Workout], hasOlder: Bool) -> (points: [TrendPoint], unit: String) {
        guard !workouts.isEmpty else { return ([], "km") }
        let hasDistance = workouts.contains { $0.distanceM != nil }
        var byWeek: [String: Double] = [:]
        for workout in workouts {
            guard let date = TrainingFormat.localDate(fromISO: workout.startTime) else { continue }
            let week = TrainingFormat.weekStart(of: date)
            let amount = hasDistance ? (workout.distanceM ?? 0) / 1000 : workout.durationS / 60
            byWeek[week, default: 0] += amount
        }
        // Only the newest workouts are loaded, so the oldest week here may be missing some.
        let weeks = byWeek.keys.sorted().dropFirst(hasOlder ? 1 : 0)
        let points = weeks.map { week in
            TrendPoint(label: TrainingFormat.dateText(week), value: byWeek[week] ?? 0)
        }
        return (points, hasDistance ? "km" : "min")
    }

    private func pendingProposals() -> [Proposal] {
        if case .content(let page, _)? = proposalsState {
            return page.items.filter { $0.status == .pending }
        }
        return []
    }
}
