import FuelstrideDesign
import FuelstrideKit
import SwiftUI

enum PlanGenerationPreviewData {
    static let goal = TrainGoalSummary(
        id: "goal-1",
        title: "Auckland Half Marathon",
        kindLabel: "Event",
        sportLabel: "Run",
        targetDateText: "18/04/2027",
        availabilityText: "4 days a week · 45 to 90 min each",
        constraints: ["No running on Mondays"]
    )

    static let review = PlanProposalReview(
        proposalId: "proposal-1",
        summary: "A four-week threshold block with a cutback week.",
        rationale: "A progressive four-week build with a cutback every fourth week.",
        weeks: [
            TrainPlanWeek(
                id: 1,
                title: "Week 1 · Base building",
                loadText: "Planned load 320",
                days: [TrainPreviewData.plannedRow]
            ),
            TrainPlanWeek(
                id: 2,
                title: "Week 2 · Build",
                loadText: "Planned load 350",
                days: []
            )
        ],
        changes: changes
    )

    static let changes: [PlanWeekChange] = {
        let current = plan(title: "Easy run", date: "2026-12-22", intensity: "easy")
        guard let proposed = plan(title: "Threshold intervals", date: "2026-12-23", intensity: "threshold")
        else { return [] }
        return PlanComparison.weeks(current: current, proposed: proposed)
    }()

    private static func plan(title: String, date: String, intensity: String) -> TrainingPlan? {
        let json = """
        {"id":"p","userId":"u","goalId":"goal-1","status":"active","startDate":"2026-12-21",
        "weeks":[{"index":1,"focus":"Base building","plannedLoad":320,"days":[
        {"id":"d1","date":"\(date)","sport":"run","title":"\(title)","purpose":"Build",
        "durationMin":50,"intensity":"\(intensity)","steps":[],"status":"planned"},
        {"id":"d2","date":"2026-12-26","sport":"run","title":"Long run","purpose":"Endurance",
        "durationMin":90,"intensity":"easy","steps":[],"status":"planned"}]}],
        "rationale":"r","generatedBy":{"model":"m","at":"2026-12-01T00:00:00Z"}}
        """
        return try? StrictJSONDecoder().decode(TrainingPlan.self, from: Data(json.utf8))
    }
}

private struct PlanGenerationPreviewHost: View {
    let state: PlanGenerationState
    let mode: PreviewMode

    var body: some View {
        PlanGenerationScreen(model: PlanGenerationViewModel(previewState: state)) {}
        .fuelstrideScheme(mode.scheme)
        .dynamicTypeSize(mode.dynamicTypeSize)
    }
}

#Preview("Generate plan · Loading · Light") {
    PlanGenerationPreviewHost(state: .loading, mode: .light)
}

#Preview("Generate plan · Goal · Light") {
    PlanGenerationPreviewHost(state: .goal(PlanGenerationPreviewData.goal), mode: .light)
}

#Preview("Generate plan · Goal · Dark") {
    PlanGenerationPreviewHost(state: .goal(PlanGenerationPreviewData.goal), mode: .dark)
}

#Preview("Generate plan · Progress · Light") {
    PlanGenerationPreviewHost(state: .generating("Building your plan…"), mode: .light)
}

#Preview("Generate plan · Review · Light") {
    PlanGenerationPreviewHost(state: .review(PlanGenerationPreviewData.review), mode: .light)
}

#Preview("Generate plan · Review · Dark") {
    PlanGenerationPreviewHost(state: .review(PlanGenerationPreviewData.review), mode: .dark)
}

#Preview("Generate plan · Review · Largest text") {
    PlanGenerationPreviewHost(state: .review(PlanGenerationPreviewData.review), mode: .largestText)
}

#Preview("Generate plan · Accepted · Light") {
    PlanGenerationPreviewHost(state: .accepted("Your new plan is active."), mode: .light)
}

#Preview("Generate plan · Rejected · Light") {
    PlanGenerationPreviewHost(
        state: .rejected("Proposal rejected. Your current plan is unchanged."),
        mode: .light
    )
}

#Preview("Generate plan · Empty · Light") {
    PlanGenerationPreviewHost(state: .empty, mode: .light)
}

#Preview("Generate plan · Offline error · Light") {
    PlanGenerationPreviewHost(state: .error(.offline), mode: .light)
}

#Preview("Generate plan · API error · Light") {
    PlanGenerationPreviewHost(
        state: .error(.api(APIError(code: .internalError, message: "The server is unavailable."))),
        mode: .light
    )
}

#Preview("Generate plan · AI unavailable · Light") {
    PlanGenerationPreviewHost(
        state: .error(.api(APIError(
            code: .featureUnavailable,
            message: "Training-plan generation is not configured on this server."
        ))),
        mode: .light
    )
}

#Preview("Generate plan · AI unavailable · Dark") {
    PlanGenerationPreviewHost(
        state: .error(.api(APIError(
            code: .featureUnavailable,
            message: "Training-plan generation is not configured on this server."
        ))),
        mode: .dark
    )
}

#Preview("Generate plan · AI unavailable · Largest text") {
    PlanGenerationPreviewHost(
        state: .error(.api(APIError(
            code: .featureUnavailable,
            message: "Training-plan generation is not configured on this server."
        ))),
        mode: .largestText
    )
}
