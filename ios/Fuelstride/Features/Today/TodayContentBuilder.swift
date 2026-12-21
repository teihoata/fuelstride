import Foundation
import FuelstrideKit

extension TodayViewModel {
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

    func todayPlannedWorkout(in plan: TrainingPlan) -> PlannedWorkout? {
        let today = TrainingFormat.todayLocalDate(now: now())
        let candidates = plan.weeks.flatMap(\.days).filter { $0.date == today }
        return candidates.first { effectiveStatus($0) == .planned } ?? candidates.first
    }

    private var hasVisibleContent: Bool {
        if case .content(let daily, _)? = dailyState, !daily.days.isEmpty {
            return true
        }
        if case .content(let plan, _)? = planState, plan.weeks.contains(where: { !$0.days.isEmpty }) {
            return true
        }
        if case .content(let page, _)? = workoutsState, !page.items.isEmpty {
            return true
        }
        if case .content(let page, _)? = proposalsState, page.items.contains(where: { $0.status == .pending }) {
            return true
        }
        if case .content? = targetsState {
            return true
        }
        if case .content(let plan, _)? = mealPlanState, !plan.days.isEmpty {
            return true
        }
        return false
    }

    private var isAnyStale: Bool {
        isStale(dailyState) || isStale(planState) || isStale(workoutsState)
            || isStale(proposalsState) || isStale(targetsState) || isStale(mealPlanState)
            || isStale(profileState) || isStale(connectionsState)
    }

    private var resolvedError: LoadError? {
        let errors: [LoadError?] = [
            loadError(dailyState), loadError(planState), loadError(workoutsState),
            loadError(proposalsState), loadError(targetsState), loadError(mealPlanState),
            loadError(profileState), loadError(connectionsState)
        ]
        if errors.contains(where: { $0 == .offline }) {
            return .offline
        }
        return errors.compactMap { $0 }.first
    }

    private func isStale<Value: Sendable>(_ state: Loadable<Value>?) -> Bool {
        if case .content(_, let isStale)? = state {
            return isStale
        }
        return false
    }

    private func loadError<Value: Sendable>(_ state: Loadable<Value>?) -> LoadError? {
        if case .error(let error)? = state {
            return error
        }
        return nil
    }

    private func buildContent() -> TodayContent {
        let nowDate = now()
        let today = TrainingFormat.todayLocalDate(now: nowDate)
        let pending = pendingProposals()
        return TodayContent(
            dateText: TrainingFormat.dateText(today),
            greeting: TrainingFormat.greeting(for: nowDate, name: profileName()),
            readiness: buildReadiness(),
            workout: buildWorkout(today: today),
            fuel: buildFuel(today: today),
            pendingProposalCount: pending.count,
            pendingProposalMessage: pendingProposalMessage(for: pending),
            syncText: syncText()
        )
    }

    private func profileName() -> String? {
        if case .content(let me, _)? = profileState {
            return me.profile.displayName
        }
        return nil
    }

    private func profileEnergyUnit() -> EnergyUnit {
        if case .content(let me, _)? = profileState {
            return me.profile.energyUnit
        }
        return .kJ
    }

    private func todayDay() -> DailySummary? {
        let today = TrainingFormat.todayLocalDate(now: now())
        if case .content(let daily, _)? = dailyState {
            return daily.days.first { $0.date == today }
        }
        return nil
    }

    private func buildReadiness() -> TodayReadiness {
        guard let day = todayDay() else {
            return .insufficientData(missing: ["Sleep", "HRV", "Resting heart rate", "Recent load"])
        }
        if case .ok(let score, let drivers)? = day.readiness {
            let mapped = drivers.map { driver in
                TodayReadinessDriver(
                    key: driver.key,
                    title: driverTitle(driver.key),
                    detail: driverDetail(driver.key, day: day),
                    contribution: Int(driver.contribution.rounded())
                )
            }
            return .scored(score: score, drivers: mapped)
        }
        var missing: [String] = []
        if day.sleepS == nil { missing.append("Sleep") }
        if day.hrvMs == nil { missing.append("HRV") }
        if day.restingHr == nil { missing.append("Resting heart rate") }
        return .insufficientData(missing: missing)
    }

    private func driverTitle(_ key: ReadinessDriverKey) -> String {
        switch key {
        case .hrv: "HRV"
        case .restingHr: "Resting heart rate"
        case .sleep: "Sleep"
        case .load: "Recent load"
        }
    }

    private func driverDetail(_ key: ReadinessDriverKey, day: DailySummary) -> String {
        switch key {
        case .hrv:
            day.hrvMs.map { "\(TrainingFormat.number($0)) ms" } ?? "No reading"
        case .restingHr:
            day.restingHr.map { "\(TrainingFormat.number($0)) bpm" } ?? "No reading"
        case .sleep:
            day.sleepS.map { TrainingFormat.sleepText(seconds: $0) } ?? "No reading"
        case .load:
            "\(TrainingFormat.number(day.load)) load"
        }
    }

    private func effectiveStatus(_ workout: PlannedWorkout) -> PlannedWorkoutStatus {
        statusOverrides[workout.id] ?? workout.status
    }

    private func buildWorkout(today: String) -> TodayWorkout? {
        let workouts: [Workout]
        if case .content(let page, _)? = workoutsState {
            workouts = page.items
        } else {
            workouts = []
        }
        if case .content(let plan, _)? = planState, let planned = todayPlannedWorkout(in: plan) {
            return plannedPresentation(planned, workouts: workouts)
        }
        let completedToday = workouts
            .filter { TrainingFormat.localDate(fromISO: $0.startTime) == today }
            .max { $0.startTime < $1.startTime }
        if let workout = completedToday {
            return TodayWorkout(
                plannedWorkoutId: nil,
                title: "\(TrainingFormat.sportLabel(workout.sport)) workout",
                subtitle: workoutSummary(workout),
                statusLabel: "Completed",
                sourceAttribution: TrainingFormat.attribution(for: workout),
                canMarkDone: false,
                canSkip: false,
                isUpdating: false
            )
        }
        return nil
    }

    private func plannedPresentation(_ planned: PlannedWorkout, workouts: [Workout]) -> TodayWorkout {
        let status = effectiveStatus(planned)
        let base = [
            TrainingFormat.sportLabel(planned.sport),
            TrainingFormat.durationMinutesText(minutes: planned.durationMin),
            TrainingFormat.intensityLabel(planned.intensity)
        ].joined(separator: " · ")
        let isUpdating = updatingWorkoutId == planned.id
        if status == .done, let matched = workouts.first(where: { $0.id == planned.completedWorkoutId }) {
            return TodayWorkout(
                plannedWorkoutId: planned.id,
                title: planned.title,
                subtitle: "Completed: \(workoutSummary(matched))",
                statusLabel: "Done",
                sourceAttribution: TrainingFormat.attribution(for: matched),
                canMarkDone: false,
                canSkip: false,
                isUpdating: isUpdating
            )
        }
        let canAct = status == .planned
        return TodayWorkout(
            plannedWorkoutId: planned.id,
            title: planned.title,
            subtitle: base,
            statusLabel: TrainingFormat.plannedStatusLabel(status),
            sourceAttribution: nil,
            canMarkDone: canAct,
            canSkip: canAct,
            isUpdating: isUpdating
        )
    }

    private func workoutSummary(_ workout: Workout) -> String {
        var parts = [TrainingFormat.sportLabel(workout.sport)]
        if let distance = workout.distanceM {
            parts.append(TrainingFormat.distanceText(meters: distance))
        }
        parts.append(TrainingFormat.durationText(seconds: workout.durationS))
        return parts.joined(separator: " · ")
    }

    private func buildFuel(today: String) -> TodayFuel? {
        let unit = profileEnergyUnit()
        let target: NutritionTargets?
        if case .content(let response, _)? = targetsState {
            target = response.targets.first { $0.date == today }
        } else {
            target = nil
        }
        let mealPlanDay: MealPlanDay?
        let hasMealPlan: Bool
        if case .content(let mealPlan, _)? = mealPlanState {
            hasMealPlan = true
            mealPlanDay = mealPlan.days.first { $0.date == today }
        } else {
            hasMealPlan = false
            mealPlanDay = nil
        }
        let meals = (mealPlanDay?.meals ?? []).map { entry in
            mealPresentation(entry, energyUnit: unit)
        }
        var mealsMessage: String?
        if meals.isEmpty {
            mealsMessage = hasMealPlan ? "No meals planned for today." : "No meal plan yet."
        }
        let targets = target.map { item in
            TodayFuelTargets(
                dayTypeLabel: dayTypeLabel(item.dayType),
                energyText: TrainingFormat.energyText(kilojoules: item.energyKJ, unit: unit),
                fibreText: "\(TrainingFormat.number(item.fibreG)) g fibre",
                fluidText: "\(Int(item.fluidMl.rounded())) ml fluid",
                proteinG: item.proteinG,
                carbsG: item.carbsG,
                fatG: item.fatG
            )
        }
        guard targets != nil || !meals.isEmpty else { return nil }
        return TodayFuel(targets: targets, meals: meals, mealsMessage: mealsMessage)
    }

    private func dayTypeLabel(_ dayType: DayType) -> String {
        switch dayType {
        case .rest: "Rest day targets"
        case .easy: "Easy day targets"
        case .hard: "Hard day targets"
        case .long: "Long day targets"
        }
    }

    private func mealPresentation(_ entry: MealEntry, energyUnit: EnergyUnit) -> TodayMeal {
        let slotLabel: String
        switch entry.slot {
        case .breakfast: slotLabel = "Breakfast"
        case .lunch: slotLabel = "Lunch"
        case .dinner: slotLabel = "Dinner"
        case .snack: slotLabel = "Snack"
        }
        let title = recipes[entry.recipeId]?.title ?? "Recipe"
        let servingsText = entry.servings == 1
            ? "1 serving"
            : "\(TrainingFormat.number(entry.servings)) servings"
        var detail = servingsText
        if let recipe = recipes[entry.recipeId] {
            let energy = recipe.perServing.energyKJ * entry.servings
            detail += " · \(TrainingFormat.energyText(kilojoules: energy, unit: energyUnit))"
        }
        return TodayMeal(
            id: "\(entry.slot.rawValue)-\(entry.recipeId)",
            slotLabel: slotLabel,
            title: title,
            detailText: detail
        )
    }

    private func pendingProposals() -> [Proposal] {
        if case .content(let page, _)? = proposalsState {
            return page.items.filter { $0.status == .pending }
        }
        return []
    }

    private func pendingProposalMessage(for pending: [Proposal]) -> String? {
        guard let first = pending.first else { return nil }
        if pending.count > 1 {
            return "\(pending.count) proposals are waiting for your review."
        }
        if first.kind == .trainingPlan {
            return "\(first.summary) Review it in Train."
        }
        return first.summary
    }

    private func syncText() -> String {
        if case .some(.error) = connectionsState {
            return "Sync status unavailable"
        }
        guard case .content(let page, _)? = connectionsState else {
            return "Not synced yet"
        }
        let synced: [(Date, String)] = page.items.compactMap { item in
            guard let iso = item.lastSyncedAt, let date = Formatters.parseISODateTime(iso) else {
                return nil
            }
            return (date, iso)
        }
        guard let latest = synced.max(by: { $0.0 < $1.0 }),
              let text = TrainingFormat.dateTimeText(latest.1)
        else {
            return "Not synced yet"
        }
        return "Last sync \(text)"
    }
}
