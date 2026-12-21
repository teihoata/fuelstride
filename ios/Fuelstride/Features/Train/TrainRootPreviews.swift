import FuelstrideDesign
import FuelstrideKit
import SwiftUI

enum TrainPreviewData {
    static let plannedRow = TrainPlannedRow(
        id: "planned-1",
        date: "2026-12-22",
        dateText: "22/12/2026",
        title: "Threshold intervals",
        detail: "Run · 50 min · Threshold",
        statusLabel: "Planned"
    )

    static let proposal: Proposal? = {
        let json = """
        {
          "id": "proposal-1",
          "userId": "user-1",
          "kind": "training_plan",
          "payload": {},
          "summary": "A four-week threshold block with a cutback week.",
          "status": "pending",
          "createdBy": "generator"
        }
        """
        return try? StrictJSONDecoder().decode(Proposal.self, from: Data(json.utf8))
    }()

    static let content = TrainContent(
        today: "2026-12-21",
        selectedDate: "2026-12-22",
        selectedDateText: "22/12/2026",
        weekDays: [
            WeekDay(id: "2026-12-21", weekday: "Mon", dayNumber: 21, isToday: true, marker: .rest),
            WeekDay(id: "2026-12-22", weekday: "Tue", dayNumber: 22, marker: .planned),
            WeekDay(id: "2026-12-23", weekday: "Wed", dayNumber: 23, marker: .rest),
            WeekDay(id: "2026-12-24", weekday: "Thu", dayNumber: 24, marker: .planned),
            WeekDay(id: "2026-12-25", weekday: "Fri", dayNumber: 25, marker: .rest),
            WeekDay(id: "2026-12-26", weekday: "Sat", dayNumber: 26, marker: .planned),
            WeekDay(id: "2026-12-27", weekday: "Sun", dayNumber: 27, marker: .rest)
        ],
        selectedPlanned: [plannedRow],
        selectedDayMessage: nil,
        planWeeks: [
            TrainPlanWeek(
                id: 1,
                title: "Week 1 · Base building",
                loadText: "Planned load 320",
                days: [plannedRow]
            ),
            TrainPlanWeek(
                id: 2,
                title: "Week 2 · Build",
                loadText: "Planned load 350",
                days: []
            )
        ],
        hasPlan: true,
        history: [
            TrainWorkoutRow(
                id: "workout-1",
                title: "Run · 10.00 km",
                detail: "20/12/2026 · 52m · avg 152 bpm",
                sourceAttribution: "Garmin Connect · Forerunner 265"
            ),
            TrainWorkoutRow(
                id: "workout-2",
                title: "Ride · 25.40 km",
                detail: "18/12/2026 · 1h 5m · avg 138 bpm",
                sourceAttribution: "Strava"
            )
        ],
        historyMessage: nil,
        trends: TrainTrends(
            loadPoints: [
                TrendPoint(label: "30/11/2026", value: 280),
                TrendPoint(label: "07/12/2026", value: 300),
                TrendPoint(label: "14/12/2026", value: 310),
                TrendPoint(label: "21/12/2026", value: 320)
            ],
            fitnessPoints: [
                TrendPoint(label: "01/12/2026", value: 38),
                TrendPoint(label: "08/12/2026", value: 44),
                TrendPoint(label: "15/12/2026", value: 51),
                TrendPoint(label: "21/12/2026", value: 56)
            ],
            fatiguePoints: [
                TrendPoint(label: "01/12/2026", value: 42),
                TrendPoint(label: "08/12/2026", value: 58),
                TrendPoint(label: "15/12/2026", value: 49),
                TrendPoint(label: "21/12/2026", value: 63)
            ],
            volumePoints: [
                TrendPoint(label: "07/12/2026", value: 32),
                TrendPoint(label: "14/12/2026", value: 41),
                TrendPoint(label: "21/12/2026", value: 36)
            ],
            averageWeeklyLoadText: "Average weekly load 310",
            volumeUnit: "km"
        ),
        pendingProposal: proposal,
        pendingProposalCount: 1,
        generateButtonTitle: "Regenerate plan"
    )

    static let noPlan = TrainContent(
        today: "2026-12-21",
        selectedDate: "2026-12-21",
        selectedDateText: "21/12/2026",
        weekDays: [
            WeekDay(id: "2026-12-21", weekday: "Mon", dayNumber: 21, isToday: true, marker: .none),
            WeekDay(id: "2026-12-22", weekday: "Tue", dayNumber: 22, marker: .none),
            WeekDay(id: "2026-12-23", weekday: "Wed", dayNumber: 23, marker: .none),
            WeekDay(id: "2026-12-24", weekday: "Thu", dayNumber: 24, marker: .none),
            WeekDay(id: "2026-12-25", weekday: "Fri", dayNumber: 25, marker: .none),
            WeekDay(id: "2026-12-26", weekday: "Sat", dayNumber: 26, marker: .none),
            WeekDay(id: "2026-12-27", weekday: "Sun", dayNumber: 27, marker: .none)
        ],
        selectedPlanned: [],
        selectedDayMessage: "No plan yet. Generate one to see your week.",
        planWeeks: [],
        hasPlan: false,
        history: [],
        historyMessage: "No completed workouts yet.",
        trends: .empty,
        pendingProposal: nil,
        pendingProposalCount: 0,
        generateButtonTitle: "Generate a plan"
    )
}

private struct TrainPreviewHost: View {
    let state: TrainScreenState
    let mode: PreviewMode

    var body: some View {
        NavigationStack {
            TrainScreen(model: TrainViewModel(previewState: state)) { _ in }
        }
        .fuelstrideScheme(mode.scheme)
        .dynamicTypeSize(mode.dynamicTypeSize)
    }
}

#Preview("Train · Loading · Light") {
    TrainPreviewHost(state: .loading, mode: .light)
}

#Preview("Train · Content · Light") {
    TrainPreviewHost(state: .content(TrainPreviewData.content, isStale: false), mode: .light)
}

#Preview("Train · Content · Dark") {
    TrainPreviewHost(state: .content(TrainPreviewData.content, isStale: false), mode: .dark)
}

#Preview("Train · Content · Largest text") {
    TrainPreviewHost(state: .content(TrainPreviewData.content, isStale: false), mode: .largestText)
}

#Preview("Train · Content · Offline stale · Light") {
    TrainPreviewHost(state: .content(TrainPreviewData.content, isStale: true), mode: .light)
}

#Preview("Train · Content · No plan yet · Light") {
    TrainPreviewHost(state: .content(TrainPreviewData.noPlan, isStale: false), mode: .light)
}

#Preview("Train · Empty · Light") {
    TrainPreviewHost(state: .empty, mode: .light)
}

#Preview("Train · Offline error · Light") {
    TrainPreviewHost(state: .error(.offline), mode: .light)
}

#Preview("Train · API error · Light") {
    TrainPreviewHost(
        state: .error(.api(APIError(code: .internalError, message: "The server is unavailable."))),
        mode: .light
    )
}
