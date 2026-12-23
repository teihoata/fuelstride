import Foundation
import FuelstrideKit
import Observation

/// Runs the generate-the-week flow: preferences, job progress, proposal review and accept or reject.
@MainActor
@Observable
final class FuelGenerateWeekViewModel {
    let services: FuelServices
    private let today: String
    private let onChanged: FuelChangeHandler?
    private let pollDelay: @Sendable () async -> Void
    private let maxPolls: Int

    private(set) var state: FuelGenerateWeekState
    private(set) var hasLoaded = false
    /// Why what is on screen is saved data that could not be refreshed.
    private(set) var refreshFailure: LoadError?
    private var loadedPreferences: FuelWeekPreferences?
    private var loadedResponse: MeResponse?
    private var chosenWeek: MealWeek
    /// Why the last tap on Generate did not start.
    private(set) var checkMessage: String?

    init(
        services: FuelServices,
        today: String = FuelCalendar.today(),
        maxPolls: Int = 60,
        pollDelay: @escaping @Sendable () async -> Void = {
            try? await Task.sleep(for: .seconds(2))
        },
        onChanged: FuelChangeHandler? = nil,
        initialState: FuelGenerateWeekState? = nil,
        initialCheckMessage: String? = nil
    ) {
        self.checkMessage = initialCheckMessage
        self.services = services
        self.today = today
        self.maxPolls = maxPolls
        self.pollDelay = pollDelay
        self.onChanged = onChanged
        self.state = initialState ?? .loading
        self.chosenWeek = MealWeek.suggested(today: today)
        if initialState != nil {
            hasLoaded = true
            if case .preferences(_, true)? = initialState {
                refreshFailure = .offline
            }
        }
    }

    func loadIfNeeded() async {
        guard !hasLoaded else { return }
        await load()
    }

    func load() async {
        hasLoaded = true
        state = .loading
        checkMessage = nil
        let (loaded, failure) = await settledState(services.account.me())
        refreshFailure = failure
        switch screenState(from: loaded) {
        case .loading:
            state = .loading
        case .empty:
            state = .empty
        case .error(let error):
            state = .error(error)
        case .content(let response, let isStale):
            show(response, isStale: isStale)
        }
    }

    func choose(_ week: MealWeek) {
        guard case .preferences(_, let isStale) = state, week != chosenWeek,
              let loadedResponse else { return }
        chosenWeek = week
        show(loadedResponse, isStale: isStale)
    }

    /// An editor for these preferences. It loads its own fresh copy.
    func makeEditor() -> MealPreferencesViewModel {
        MealPreferencesViewModel(services: services.account, confirmations: services.confirmations)
    }

    /// Shows what the editor saved, which also clears an earlier failure to build a week.
    func applySaved(_ response: MeResponse) {
        checkMessage = nil
        show(response, isStale: false)
    }

    /// Generates only from what the server holds now: never from a cached or changed copy.
    func generate() async {
        guard case .preferences(let preferences, false) = state else { return }
        checkMessage = nil
        state = .generating(preferences)
        switch await services.account.freshMe() {
        case .success(let response):
            guard makePreferences(from: response) == preferences else {
                show(response, isStale: false)
                checkMessage = "Your preferences have changed. Check them, then generate."
                return
            }
        case .offline:
            state = .preferences(preferences, isStale: true)
            // No answer is not proof the phone is offline, so only the general wording is used.
            refreshFailure = .api(APIError(code: .upstreamError, message: "Could not reach Fuelstride"))
            checkMessage = "Your preferences couldn't be checked. Nothing was generated."
            return
        case .failure(let error):
            state = .preferences(preferences, isStale: false)
            checkMessage = "Your preferences couldn't be checked, so nothing was generated. \(error.message)"
            return
        }
        let result = await services.nutrition.generateMealPlan(weekStart: preferences.weekStart)
        switch result {
        case .success(let accepted):
            await pollJob(id: accepted.jobId, requestedWeekStart: preferences.weekStart)
        case .offline:
            state = .error(.offline)
        case .failure(let error):
            state = .error(FuelScreenError(error))
        }
    }

    func accept() async {
        guard case .review(let review) = state else { return }
        await submit(.accept, review: review)
    }

    func reject() async {
        guard case .review(let review) = state else { return }
        await submit(.reject, review: review)
    }

    func retrySubmission() async {
        guard case .submissionFailed(let decision, let review, _) = state else { return }
        await submit(decision, review: review)
    }

    func returnToReview() {
        guard case .submissionFailed(_, let review, _) = state else { return }
        state = .review(review)
    }

    func startAgain() {
        guard let loadedPreferences else { return }
        state = .preferences(loadedPreferences, isStale: false)
    }

    func retry() async {
        await load()
    }

    private func show(_ response: MeResponse, isStale: Bool) {
        let preferences = makePreferences(from: response)
        loadedResponse = response
        loadedPreferences = preferences
        state = .preferences(preferences, isStale: isStale)
        if !isStale {
            refreshFailure = nil
        }
    }

    private func makePreferences(from response: MeResponse) -> FuelWeekPreferences {
        let profile = response.profile
        return FuelWeekPreferences(
            weekStart: chosenWeek.weekStart(today: today),
            pattern: profile.dietary.pattern,
            allergens: profile.dietary.allergens,
            dislikes: profile.dietary.dislikes,
            cookingSkill: profile.dietary.cookingSkill,
            maxWeeknightMinutes: profile.dietary.maxWeeknightMinutes,
            householdSize: profile.householdSize,
            week: chosenWeek,
            passedDays: chosenWeek.passedDays(today: today),
            isStartingValues: needsPreferenceCheck(response, confirmations: services.confirmations)
        )
    }

    private func pollJob(id: String, requestedWeekStart: String) async {
        var attempt = 0
        while attempt < maxPolls {
            let result = await services.jobs.getJob(id: id)
            switch result {
            case .success(let job):
                switch job.status {
                case .succeeded:
                    await loadProposal(
                        id: job.result?.proposalId,
                        requestedWeekStart: requestedWeekStart
                    )
                    return
                case .failed:
                    if job.error?.code == .validationError, let loadedResponse {
                        let preferences = MealPreferences(profile: loadedResponse.profile)
                        state = .error(.noWeekFits(MealWeekAdvice.message(for: preferences)))
                    } else if let error = job.error {
                        state = .error(FuelScreenError(error))
                    } else {
                        state = .error(.api("The meal plan could not be generated."))
                    }
                    return
                case .queued, .running:
                    break
                }
            case .offline:
                state = .error(.offline)
                return
            case .failure(let error):
                state = .error(.api(error.message))
                return
            }
            attempt += 1
            if attempt < maxPolls {
                await pollDelay()
            }
        }
        state = .error(.api("The meal plan is still generating. Try again in a moment."))
    }

    private func submit(_ decision: FuelProposalDecision, review: FuelWeekReview) async {
        state = .submitting(decision, review)
        switch decision {
        case .accept:
            let result = await services.proposals.acceptProposal(id: review.proposalId)
            switch result {
            case .success(let proposal):
                let decoded = try? StrictJSONDecoder().decode(MealPlan.self, from: proposal.payload)
                onChanged?()
                state = .accepted(decoded ?? review.plan)
            case .offline:
                state = .submissionFailed(decision, review, .offline)
            case .failure(let error):
                state = .submissionFailed(decision, review, .api(error.message))
            }
        case .reject:
            let result = await services.proposals.rejectProposal(
                id: review.proposalId,
                body: RejectProposalBody()
            )
            switch result {
            case .success:
                onChanged?()
                state = .rejected
            case .offline:
                state = .submissionFailed(decision, review, .offline)
            case .failure(let error):
                state = .submissionFailed(decision, review, .api(error.message))
            }
        }
    }
}

private extension FuelGenerateWeekViewModel {
    /// Finds the proposal this job made. An older one for the same week may have been built from
    /// other preferences, so the week alone is used only when the job does not name its proposal.
    func loadProposal(id: String?, requestedWeekStart: String) async {
        var cursor: String?
        var fallback: (Proposal, MealPlan)?
        var hadUnreadable = false
        repeat {
            let query = ProposalListQuery(cursor: cursor, limit: 100, kind: .mealPlan, status: .pending)
            switch await lastLoadableState(services.proposals.proposals(query: query)) {
            case .loading, .refreshFailed:
                state = .error(.api("No meal plan proposal was returned."))
                return
            case .empty:
                cursor = nil
            case .error(let error):
                state = .error(FuelScreenError(error))
                return
            case .content(let page, _):
                for proposal in page.items where id == nil || proposal.id == id {
                    guard let plan = try? StrictJSONDecoder().decode(MealPlan.self, from: proposal.payload) else {
                        hadUnreadable = true
                        continue
                    }
                    // Oldest first, so the last match is the newest.
                    if plan.weekStart == requestedWeekStart {
                        fallback = (proposal, plan)
                    }
                }
                cursor = id != nil && fallback != nil ? nil : page.nextCursor
            }
        } while cursor != nil
        if let (proposal, plan) = fallback {
            await loadReview(proposal: proposal, plan: plan)
        } else if hadUnreadable {
            state = .error(.api("The meal plan proposal could not be read."))
        } else {
            state = .empty
        }
    }

    func loadReview(proposal: Proposal, plan: MealPlan) async {
        guard !plan.days.isEmpty else {
            state = .empty
            return
        }
        let recipes = await loadRecipes(for: plan)
        guard let recipes else {
            state = .error(.api("A recipe in the proposed week could not be loaded."))
            return
        }
        let sortedDays = plan.days.sorted { $0.date < $1.date }
        var reviewDays: [FuelReviewDay] = []
        for day in sortedDays {
            var reviewMeals: [FuelReviewMeal] = []
            for (index, meal) in day.meals.enumerated() {
                guard let recipe = recipes[meal.recipeId] else {
                    state = .error(.api("A recipe in the proposed week could not be loaded."))
                    return
                }
                let identifier = "\(day.date)-\(index)-\(meal.slot.rawValue)-\(meal.recipeId)"
                reviewMeals.append(FuelReviewMeal(
                    id: identifier,
                    slotTitle: meal.slot.fuelTitle,
                    recipeTitle: recipe.title,
                    servingsText: FuelFormat.servings(meal.servings),
                    recipeId: recipe.id,
                    ingredients: recipe.ingredients
                ))
            }
            reviewDays.append(FuelReviewDay(
                id: day.date,
                dateText: FuelCalendar.displayDate(day.date),
                meals: reviewMeals
            ))
        }
        let review = FuelWeekReview(
            proposalId: proposal.id,
            summary: proposal.summary,
            weekStart: plan.weekStart,
            plan: plan,
            days: reviewDays
        )
        state = .review(review)
    }

    func loadRecipes(for plan: MealPlan) async -> [String: Recipe]? {
        var recipes: [String: Recipe] = [:]
        var seen: Set<String> = []
        for day in plan.days {
            for meal in day.meals where seen.insert(meal.recipeId).inserted {
                let loaded = await lastLoadableState(services.nutrition.recipe(id: meal.recipeId))
                guard case .content(let recipe, _) = loaded else {
                    return nil
                }
                recipes[meal.recipeId] = recipe
            }
        }
        return recipes
    }
}

private extension JSONValue {
    /// The proposal a finished meal-plan job says it made.
    var proposalId: String? {
        guard case .object(let fields) = self, case .string(let id)? = fields["proposalId"] else { return nil }
        return id
    }
}
