import Foundation
import Observation

/// Drives the Goal step: kind, title, sport, target date and weekly availability.
@MainActor
@Observable
public final class GoalViewModel {
    public var kind: GoalKind {
        didSet { persistDraft() }
    }

    public var title: String {
        didSet { persistDraft() }
    }

    public var sport: Sport? {
        didSet { persistDraft() }
    }

    public var usesTargetDate: Bool {
        didSet { persistDraft() }
    }

    public var targetDate: Date {
        didSet { persistDraft() }
    }

    public var daysPerWeek: Int {
        didSet { persistDraft() }
    }

    public var minutesPerDay: String {
        didSet { persistDraft() }
    }

    /// Whether a saved weight goal keeps its target weight. The apps do not ask for one, but a goal
    /// made through the API can have it, and it moves energy targets.
    public var keepsTargetValue = true

    public private(set) var isLoading = false
    public private(set) var error: OnboardingError?
    public private(set) var titleError: String?
    public private(set) var daysError: String?
    public private(set) var minutesError: String?
    public private(set) var targetDateError: String?

    @ObservationIgnored private let goals: any OnboardingGoalService
    @ObservationIgnored private let store: any OnboardingProgressStore
    @ObservationIgnored private let initialProgress: OnboardingProgress
    @ObservationIgnored private let now: @Sendable () -> Date
    /// The account's goal as this step showed it, so an untouched one is left alone.
    @ObservationIgnored private var saved: (goal: Goal, draft: GoalDraft)?

    public init(
        goals: any OnboardingGoalService,
        store: any OnboardingProgressStore,
        initialProgress: OnboardingProgress = OnboardingProgress(),
        now: @escaping @Sendable () -> Date = { Date() }
    ) {
        self.goals = goals
        self.store = store
        self.initialProgress = initialProgress
        self.now = now
        let draft = initialProgress.goal
        self.kind = draft.kind
        self.title = draft.title
        self.sport = draft.sport
        self.usesTargetDate = draft.usesTargetDate
        self.daysPerWeek = draft.daysPerWeek
        self.minutesPerDay = draft.minutesPerDay
        if let parsed = OnboardingDates.date(fromLocalDate: draft.targetDate) {
            self.targetDate = parsed
        } else {
            self.targetDate = now().addingTimeInterval(8 * 7 * 24 * 60 * 60)
        }
    }

    /// Shows the goal an existing account already has, instead of asking for a second one.
    public func loadSaved() async {
        guard (store.load() ?? initialProgress).goalId == nil, trimmedTitle.isEmpty else { return }
        guard case .success(let response) = await goals.currentGoal(),
              let goal = response.goal,
              trimmedTitle.isEmpty
        else { return }
        show(goal)
        _ = persistOnboardingProgress(store: store, fallback: initialProgress) { progress in
            progress.goalId = goal.id
        }
    }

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
        var clear: [GoalClearableField] = []
        if sport == nil, goal.sport != nil { clear.append(.sport) }
        if !usesTargetDate, goal.targetDate != nil { clear.append(.targetDate) }
        // A change of kind drops the target value on the server.
        if !keepsTargetValue, kind == goal.kind, goal.targetValue != nil { clear.append(.targetValue) }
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

    /// The error text for a banner, if any.
    public var errorMessage: String? {
        error?.message
    }

    /// The current Target date as a LocalDate string.
    public var targetDateString: String {
        OnboardingDates.localDateString(from: targetDate)
    }

    /// Validates the goal fields and availability.
    public func validate() -> Bool {
        titleError = validateTitle()
        daysError = validateDays()
        minutesError = validateMinutes()
        targetDateError = validateTargetDate()
        return titleError == nil
            && daysError == nil
            && minutesError == nil
            && targetDateError == nil
    }

    /// The goal create body for the current values.
    public func makeCreateBody() -> GoalCreateBody {
        GoalCreateBody(
            kind: kind,
            title: trimmedTitle,
            sport: sport,
            targetDate: targetDateValue,
            targetValue: nil,
            availability: availability,
            constraints: []
        )
    }

    /// The goal update body for every current value, removing the ones the form leaves empty.
    /// Constraints are not asked here, so none are sent.
    public func makeUpdateBody() -> GoalUpdateBody {
        var clear: [GoalClearableField] = []
        if sport == nil { clear.append(.sport) }
        if !usesTargetDate { clear.append(.targetDate) }
        return GoalUpdateBody(
            kind: kind,
            title: trimmedTitle,
            sport: sport,
            targetDate: targetDateValue,
            targetValue: nil,
            availability: availability,
            constraints: nil,
            status: nil,
            clear: clear.isEmpty ? nil : clear
        )
    }

    /// Creates or updates the goal and moves on. Returns true on success.
    public func submit() async -> Bool {
        guard !isLoading else { return false }
        error = nil
        if let saved, makeChanges() == nil {
            advance(with: saved.goal)
            return true
        }
        guard validate() else { return false }
        persistDraft()
        isLoading = true
        defer { isLoading = false }
        let latest = store.load() ?? initialProgress
        let existingId = latest.goalId ?? initialProgress.goalId
        let result: APIResult<Goal>
        if let existingId {
            let body = saved.flatMap { $0.goal.id == existingId ? makeChanges() : nil } ?? makeUpdateBody()
            let updated = await goals.updateGoal(id: existingId, body)
            if case .failure(let apiError) = updated, apiError.code == .notFound {
                result = await goals.createGoal(makeCreateBody())
            } else {
                result = updated
            }
        } else {
            result = await goals.createGoal(makeCreateBody())
        }
        switch result {
        case .success(let goal):
            advance(with: goal)
            return true
        case .failure(let apiError):
            error = .api(apiError.code)
            return false
        case .offline:
            error = .offline
            return false
        }
    }

    /// The training days for a number of days per week, Monday = 0 through Sunday = 6.
    public static func trainingWeekdays(daysPerWeek: Int) -> [Int] {
        let count = min(max(daysPerWeek, 0), 7)
        guard count > 0 else { return [] }
        if count == 7 {
            return Array(0..<7)
        }
        return (0..<count).map { index in (index * 7) / count }
    }

    /// Builds the weekly availability for the goal payload.
    public static func availability(daysPerWeek: Int, minutesPerDay: Int) -> GoalAvailability {
        var minutes = Array(repeating: 0, count: 7)
        for index in trainingWeekdays(daysPerWeek: daysPerWeek) {
            minutes[index] = max(0, minutesPerDay)
        }
        return GoalAvailability(daysPerWeek: daysPerWeek, minutesPerDay: minutes)
    }

    private var trimmedTitle: String {
        title.trimmingCharacters(in: .whitespacesAndNewlines)
    }

    private var targetDateValue: String? {
        usesTargetDate ? targetDateString : nil
    }

    private var parsedMinutes: Int? {
        Int(minutesPerDay.trimmingCharacters(in: .whitespacesAndNewlines))
    }

    private var availability: GoalAvailability {
        Self.availability(daysPerWeek: daysPerWeek, minutesPerDay: parsedMinutes ?? 1)
    }

    private func validateTitle() -> String? {
        guard !trimmedTitle.isEmpty else {
            return "Enter a title for your goal, like 'Auckland Half Marathon'."
        }
        return nil
    }

    private func validateDays() -> String? {
        guard (1...7).contains(daysPerWeek) else {
            return "Choose between 1 and 7 days per week."
        }
        return nil
    }

    private func validateMinutes() -> String? {
        let text = minutesPerDay.trimmingCharacters(in: .whitespacesAndNewlines)
        guard let minutes = Int(text) else {
            return "Enter minutes per day as a whole number, like 45."
        }
        guard (1...1440).contains(minutes) else {
            return "Enter between 1 and 1440 minutes per day."
        }
        return nil
    }

    private func validateTargetDate() -> String? {
        // A date already saved stands, even once it has passed.
        guard usesTargetDate, targetDateString != saved?.goal.targetDate else { return nil }
        let today = OnboardingDates.today(now: now())
        guard targetDateString >= today else {
            return "Choose a target date today or later."
        }
        return nil
    }

    private var currentDraft: GoalDraft {
        GoalDraft(
            kind: kind,
            title: title,
            sport: sport,
            usesTargetDate: usesTargetDate,
            targetDate: targetDateString,
            daysPerWeek: daysPerWeek,
            minutesPerDay: minutesPerDay
        )
    }

    private func persistDraft() {
        let draft = currentDraft
        _ = persistOnboardingProgress(store: store, fallback: initialProgress) { progress in
            progress.goal = draft
        }
    }

    private func advance(with goal: Goal) {
        let draft = GoalDraft(
            kind: kind,
            title: trimmedTitle,
            sport: sport,
            usesTargetDate: usesTargetDate,
            targetDate: targetDateString,
            daysPerWeek: daysPerWeek,
            minutesPerDay: minutesPerDay
        )
        _ = persistOnboardingProgress(store: store, fallback: initialProgress) { progress in
            progress.goal = draft
            progress.goalId = goal.id
            progress.goalTitle = goal.title
            progress.currentStep = .connectSources
        }
    }
}
