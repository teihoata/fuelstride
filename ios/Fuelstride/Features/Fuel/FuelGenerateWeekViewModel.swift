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
    private var loadedPreferences: FuelWeekPreferences?

    init(
        services: FuelServices,
        today: String = FuelCalendar.today(),
        maxPolls: Int = 60,
        pollDelay: @escaping @Sendable () async -> Void = {
            try? await Task.sleep(for: .seconds(2))
        },
        onChanged: FuelChangeHandler? = nil,
        initialState: FuelGenerateWeekState? = nil
    ) {
        self.services = services
        self.today = today
        self.maxPolls = maxPolls
        self.pollDelay = pollDelay
        self.onChanged = onChanged
        self.state = initialState ?? .loading
        if initialState != nil {
            hasLoaded = true
        }
    }

    func loadIfNeeded() async {
        guard !hasLoaded else { return }
        await load()
    }

    func load() async {
        hasLoaded = true
        state = .loading
        let loaded = await lastLoadableState(services.account.me())
        switch screenState(from: loaded) {
        case .loading:
            state = .loading
        case .empty:
            state = .empty
        case .error(let error):
            state = .error(error)
        case .content(let response, let isStale):
            let preferences = makePreferences(from: response.profile)
            loadedPreferences = preferences
            state = .preferences(preferences, isStale: isStale)
        }
    }

    func generate() async {
        guard case .preferences(let preferences, _) = state else { return }
        state = .generating(preferences)
        let result = await services.nutrition.generateMealPlan(weekStart: preferences.weekStart)
        switch result {
        case .success(let accepted):
            await pollJob(id: accepted.jobId)
        case .offline:
            state = .error(.offline)
        case .failure(let error):
            state = .error(.api(error.message))
        }
    }

    func accept() async {
        await submit(.accept)
    }

    func reject() async {
        await submit(.reject)
    }

    func startAgain() {
        guard let loadedPreferences else { return }
        state = .preferences(loadedPreferences, isStale: false)
    }

    func retry() async {
        await load()
    }

    private func makePreferences(from profile: Profile) -> FuelWeekPreferences {
        FuelWeekPreferences(
            weekStart: FuelCalendar.weekStart(for: today),
            pattern: profile.dietary.pattern,
            allergens: profile.dietary.allergens,
            dislikes: profile.dietary.dislikes,
            cookingSkill: profile.dietary.cookingSkill,
            maxWeeknightMinutes: profile.dietary.maxWeeknightMinutes,
            householdSize: profile.householdSize
        )
    }

    private func pollJob(id: String) async {
        var attempt = 0
        while attempt < maxPolls {
            let result = await services.jobs.getJob(id: id)
            switch result {
            case .success(let job):
                switch job.status {
                case .succeeded:
                    await loadProposal()
                    return
                case .failed:
                    let message = job.error?.message ?? "The meal plan could not be generated."
                    state = .error(.api(message))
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

    private func loadProposal() async {
        let query = ProposalListQuery(limit: 20, kind: .mealPlan, status: .pending)
        let loaded = await lastLoadableState(services.proposals.proposals(query: query))
        switch loaded {
        case .loading:
            state = .error(.api("No meal plan proposal was returned."))
        case .empty:
            state = .empty
        case .error(let error):
            state = .error(FuelScreenError(error))
        case .content(let page, _):
            guard let proposal = page.items.first else {
                state = .empty
                return
            }
            guard let plan = try? StrictJSONDecoder().decode(MealPlan.self, from: proposal.payload) else {
                state = .error(.api("The meal plan proposal could not be read."))
                return
            }
            await loadReview(proposal: proposal, plan: plan)
        }
    }

    private func loadReview(proposal: Proposal, plan: MealPlan) async {
        guard !plan.days.isEmpty else {
            state = .empty
            return
        }
        let titles = await loadRecipeTitles(for: plan)
        guard let titles else {
            state = .error(.api("A recipe in the proposed week could not be loaded."))
            return
        }
        let sortedDays = plan.days.sorted { $0.date < $1.date }
        var reviewDays: [FuelReviewDay] = []
        for day in sortedDays {
            var reviewMeals: [FuelReviewMeal] = []
            for (index, meal) in day.meals.enumerated() {
                guard let title = titles[meal.recipeId] else {
                    state = .error(.api("A recipe in the proposed week could not be loaded."))
                    return
                }
                let identifier = "\(day.date)-\(index)-\(meal.slot.rawValue)-\(meal.recipeId)"
                reviewMeals.append(FuelReviewMeal(
                    id: identifier,
                    slotTitle: meal.slot.fuelTitle,
                    recipeTitle: title,
                    servingsText: FuelFormat.servings(meal.servings)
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

    private func loadRecipeTitles(for plan: MealPlan) async -> [String: String]? {
        var titles: [String: String] = [:]
        var seen: Set<String> = []
        for day in plan.days {
            for meal in day.meals where seen.insert(meal.recipeId).inserted {
                let loaded = await lastLoadableState(services.nutrition.recipe(id: meal.recipeId))
                guard case .content(let recipe, _) = loaded else {
                    return nil
                }
                titles[meal.recipeId] = recipe.title
            }
        }
        return titles
    }

    private func submit(_ decision: FuelProposalDecision) async {
        guard case .review(let review) = state else { return }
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
                state = .error(.offline)
            case .failure(let error):
                state = .error(.api(error.message))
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
                state = .error(.offline)
            case .failure(let error):
                state = .error(.api(error.message))
            }
        }
    }
}
