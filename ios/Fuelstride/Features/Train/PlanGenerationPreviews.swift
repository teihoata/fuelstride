import FuelstrideDesign
import FuelstrideKit
import SwiftUI

private enum PlanGenerationPreviewData {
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
        ]
    )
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
