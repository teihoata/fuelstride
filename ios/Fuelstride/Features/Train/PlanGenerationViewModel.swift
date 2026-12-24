import Foundation
import FuelstrideKit
import Observation

/// Drives generate or regenerate plan: goal summary, job progress, proposal review and decision.
@MainActor
@Observable
final class PlanGenerationViewModel {
    private(set) var state: PlanGenerationState
    private(set) var actionError: String?
    private(set) var isSubmittingAction = false
    private(set) var didDecide = false

    let service: (any TrainServicing)?
    let initialProposal: Proposal?
    /// The plan in use, shown as "before" beside each proposed week.
    let currentPlan: TrainingPlan?
    let pollDelay: @Sendable () async -> Void
    let maxPollAttempts: Int
    var hasLoaded = false

    init(
        service: any TrainServicing,
        initialProposal: Proposal? = nil,
        currentPlan: TrainingPlan? = nil,
        maxPollAttempts: Int = 60,
        pollDelay: @escaping @Sendable () async -> Void = {
            try? await Task.sleep(for: .seconds(2))
        }
    ) {
        self.service = service
        self.initialProposal = initialProposal
        self.currentPlan = currentPlan
        self.maxPollAttempts = maxPollAttempts
        self.pollDelay = pollDelay
        self.state = .loading
    }

    init(previewState: PlanGenerationState) {
        self.service = nil
        self.initialProposal = nil
        self.currentPlan = nil
        self.maxPollAttempts = 1
        self.pollDelay = {}
        self.state = previewState
        self.hasLoaded = true
    }

    func loadIfNeeded() async {
        guard !hasLoaded, service != nil else { return }
        hasLoaded = true
        await reload()
    }

    func reload() async {
        guard let service else { return }
        state = .loading
        actionError = nil
        didDecide = false
        if let initialProposal {
            applyProposal(initialProposal)
            return
        }
        var settled = false
        for await update in service.goals() {
            if case .loading = update { continue }
            settled = true
            applyGoals(update)
        }
        if !settled {
            state = .empty
        }
    }

    func generate() async {
        guard let service, case .goal(let summary) = state else { return }
        actionError = nil
        state = .generating("Asking for a new plan…")
        let goalId = summary.id
        let result = await service.generateTrainingPlan(goalId: goalId)
        switch result {
        case .success(let accepted):
            await pollJob(id: accepted.jobId, service: service, goalId: goalId)
        case .offline:
            state = .error(.offline)
        case .failure(let error):
            state = .error(.api(error))
        }
    }

    func accept() async {
        await decide(accepted: true)
    }

    func reject() async {
        await decide(accepted: false)
    }

    private func applyGoals(_ update: Loadable<GoalListResponse>) {
        switch update {
        case .loading, .refreshFailed:
            break
        case .empty:
            state = .empty
        case .error(let error):
            state = .error(error)
        case .content(let page, _):
            if let goal = page.items.first(where: { $0.status == .active }) ?? page.items.first {
                state = .goal(goalSummary(goal))
            } else {
                state = .empty
            }
        }
    }

    private func pollJob(id: String, service: any TrainServicing, goalId: String) async {
        for attempt in 0..<maxPollAttempts {
            if attempt > 0 {
                await pollDelay()
            }
            let result = await service.job(id: id)
            switch result {
            case .offline:
                state = .error(.offline)
                return
            case .failure(let error):
                state = .error(.api(error))
                return
            case .success(let job):
                switch job.status {
                case .queued:
                    state = .generating("Waiting to start your plan…")
                case .running:
                    state = .generating("Building your plan…")
                case .succeeded:
                    await loadProposal(service: service, goalId: goalId)
                    return
                case .failed:
                    let code = job.error?.code ?? .internalError
                    let message = job.error?.message ?? "The plan could not be generated."
                    state = .error(.api(APIError(code: code, message: message)))
                    return
                }
            }
        }
        state = .error(.api(APIError(
            code: .upstreamError,
            message: "Plan generation is taking too long. Try again."
        )))
    }

    private func loadProposal(service: any TrainServicing, goalId: String) async {
        let query = ProposalListQuery(limit: 20, kind: .trainingPlan, status: .pending)
        var proposals: [Proposal] = []
        var streamError: LoadError?
        for await update in service.proposals(query: query) {
            switch update {
            case .loading, .refreshFailed:
                break
            case .empty:
                proposals = []
            case .error(let error):
                streamError = error
            case .content(let page, _):
                proposals = page.items.filter { $0.status == .pending }
            }
        }
        let matching = proposals.compactMap { proposal -> Proposal? in
            guard let plan = try? StrictJSONDecoder().decode(TrainingPlan.self, from: proposal.payload),
                  plan.goalId == goalId
            else {
                return nil
            }
            return proposal
        }
        if let proposal = matching.max(by: { $0.id < $1.id }) {
            applyProposal(proposal)
        } else if let streamError {
            state = .error(streamError)
        } else {
            state = .error(.api(APIError(
                code: .internalError,
                message: "No plan proposal was created."
            )))
        }
    }

    private func applyProposal(_ proposal: Proposal) {
        guard let plan = try? StrictJSONDecoder().decode(TrainingPlan.self, from: proposal.payload) else {
            state = .error(.api(APIError(
                code: .internalError,
                message: "The plan proposal could not be read."
            )))
            return
        }
        let weeks = plan.weeks.map { week in
            TrainPlanWeek(
                id: week.index,
                title: "Week \(week.index) · \(week.focus)",
                loadText: "Planned load \(TrainingFormat.number(week.plannedLoad))",
                days: week.days.map { planned in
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
                        statusLabel: TrainingFormat.plannedStatusLabel(planned.status)
                    )
                }
            )
        }
        state = .review(PlanProposalReview(
            proposalId: proposal.id,
            summary: proposal.summary,
            rationale: plan.rationale,
            weeks: weeks,
            changes: PlanComparison.weeks(current: currentPlan, proposed: plan)
        ))
    }

    private func decide(accepted: Bool) async {
        guard let service, case .review(let review) = state, !isSubmittingAction else { return }
        actionError = nil
        isSubmittingAction = true
        let result = accepted
            ? await service.acceptProposal(id: review.proposalId)
            : await service.rejectProposal(id: review.proposalId)
        isSubmittingAction = false
        switch result {
        case .success:
            didDecide = true
            state = accepted
                ? .accepted("Your new plan is active.")
                : .rejected("Proposal rejected. Your current plan is unchanged.")
        case .offline:
            actionError = "You're offline. Connect to the internet and try again."
        case .failure(let error):
            let verb = accepted ? "accept" : "reject"
            actionError = "Could not \(verb) the proposal: \(error.message)"
        }
    }

    private func goalSummary(_ goal: Goal) -> TrainGoalSummary {
        let minutes = goal.availability.minutesPerDay.filter { $0 > 0 }
        let minutesText: String
        if let low = minutes.min(), let high = minutes.max() {
            minutesText = low == high ? "\(low) min" : "\(low) to \(high) min"
        } else {
            minutesText = "flexible time"
        }
        let kindLabel: String
        switch goal.kind {
        case .event: kindLabel = "Event"
        case .weight: kindLabel = "Weight"
        case .performance: kindLabel = "Performance"
        case .generalFitness: kindLabel = "General fitness"
        case .strength: kindLabel = "Strength"
        }
        return TrainGoalSummary(
            id: goal.id,
            title: goal.title,
            kindLabel: kindLabel,
            sportLabel: goal.sport.map(TrainingFormat.sportLabel),
            targetDateText: goal.targetDate.map(TrainingFormat.dateText),
            availabilityText: "\(goal.availability.daysPerWeek) days a week · \(minutesText) each",
            constraints: goal.constraints
        )
    }
}
