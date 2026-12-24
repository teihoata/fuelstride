import Foundation

/// The form over a goal the account already has, in onboarding and afterwards.
extension GoalViewModel {
    /// Fills the form with a saved goal; later changes are measured against it.
    public func show(_ goal: Goal) {
        kind = goal.kind
        sport = goal.sport
        daysPerWeek = goal.availability.daysPerWeek
        if let minutes = goal.availability.minutesPerDay.first(where: { $0 > 0 }) {
            minutesPerDay = String(minutes)
        }
        if let date = goal.targetDate.flatMap({ OnboardingDates.date(fromLocalDate: $0) }) {
            usesTargetDate = true
            targetDate = date
        } else {
            usesTargetDate = false
        }
        title = goal.title
        keepsTargetValue = true
        error = nil
        saved = (goal, currentDraft)
    }

    /// The saved weight target, while the form is still on the kind it belongs to.
    public var targetWeightText: String? {
        guard let goal = saved?.goal, goal.kind == .weight, kind == .weight,
              let value = goal.targetValue
        else { return nil }
        return "\(value.formatted(.number.precision(.fractionLength(0...1)))) kg"
    }

    /// Says what the one minutes field cannot show: saved days that differ from each other.
    public var availabilityNote: String? {
        guard let minutes = saved?.goal.availability.minutesPerDay,
              Set(minutes.filter { $0 > 0 }).count > 1
        else { return nil }
        let names = ["Mon", "Tue", "Wed", "Thu", "Fri", "Sat", "Sun"]
        let days = zip(names, minutes).filter { $0.1 > 0 }.map { "\($0.0) \($0.1) min" }
        return "Saved days differ: \(days.joined(separator: ", ")). "
            + "They stay as they are unless you change the days or minutes."
    }

    /// Only what the form has changed from the saved goal, or nil when nothing has.
    public func makeChanges() -> GoalUpdateBody? {
        guard let saved else { return nil }
        let goal = saved.goal
        let clear = removedFields(from: goal)
        let availabilityChanged = daysPerWeek != saved.draft.daysPerWeek
            || minutesPerDay != saved.draft.minutesPerDay
        let body = GoalUpdateBody(
            kind: kind == goal.kind ? nil : kind,
            title: title == saved.draft.title || trimmedTitle == goal.title ? nil : trimmedTitle,
            sport: sport == goal.sport ? nil : sport,
            targetDate: targetDateValue == goal.targetDate ? nil : targetDateValue,
            availability: availabilityChanged ? availability : nil,
            clear: clear.isEmpty ? nil : clear
        )
        return body == GoalUpdateBody() ? nil : body
    }

    private func removedFields(from goal: Goal) -> [GoalClearableField] {
        var clear: [GoalClearableField] = []
        if sport == nil, goal.sport != nil { clear.append(.sport) }
        if !usesTargetDate, goal.targetDate != nil { clear.append(.targetDate) }
        // A change of kind drops the target value on the server.
        if !keepsTargetValue, kind == goal.kind, goal.targetValue != nil { clear.append(.targetValue) }
        return clear
    }

    /// Saves the form outside onboarding: changes the shown goal, or adds one when there is none.
    /// Returns the stored goal, or nil with `error` or a field error set.
    public func save() async -> Goal? {
        guard !isLoading else { return nil }
        error = nil
        if let saved, makeChanges() == nil { return saved.goal }
        guard validate() else { return nil }
        isLoading = true
        defer { isLoading = false }
        let result: APIResult<Goal>
        if let saved, let changes = makeChanges() {
            result = await goals.updateGoal(id: saved.goal.id, changes)
        } else {
            // A goal made meanwhile (another phone, or a lost answer) is changed, not doubled.
            switch await goals.currentGoal() {
            case .success(let response):
                if let goal = response.goal {
                    result = await goals.updateGoal(id: goal.id, makeUpdateBody())
                } else {
                    result = await goals.createGoal(makeCreateBody())
                }
            case .failure(let apiError):
                result = .failure(apiError)
            case .offline:
                result = .offline
            }
        }
        switch result {
        case .success(let goal):
            show(goal)
            return goal
        case .failure(let apiError):
            error = .api(apiError.code)
        case .offline:
            error = .offline
        }
        return nil
    }
}
