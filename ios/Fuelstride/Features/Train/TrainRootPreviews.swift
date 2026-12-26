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
        statusLabel: "Planned",
        purpose: "4 × 8 min at threshold, 2 min easy between.",
        durationMinutes: 52,
        intensity: .threshold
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

    /// A week three days in: two done, a rest day and four to come.
    static let skyline: [SkylineDay] = [
        ("2026-12-21", 60.0, PlannedWorkoutStatus.done), ("2026-12-22", 92.0, .planned), ("2026-12-23", 0, nil),
        ("2026-12-24", 45.0, .planned), ("2026-12-25", 70.0, .planned), ("2026-12-26", 105.0, .planned),
        ("2026-12-27", 30.0, .planned)
    ].map { date, load, status in
        SkylineDay(
            date: date,
            load: load,
            isRest: status == nil,
            isToday: date == "2026-12-22",
            isFuture: date > "2026-12-22",
            status: status
        )
    }

    static var content: TrainContent {
        var value = base
        value.heroEyebrow = "Week 3 of 12 · 21/12 – 27/12"
        value.heroStatement = "Week 3. Build."
        value.skyline = skyline
        value.proposalFootnote = "2 days change across 1 week"
        return value
    }

    static var noPlanContent: TrainContent {
        var value = noPlan
        value.heroStatement = "No plan yet. Build one."
        value.skyline = TrainSkyline.days(today: "2026-12-21", plan: nil, dailyLoads: [:], statuses: [:])
        return value
    }

    private static let base = TrainContent(
        today: "2026-12-22",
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
                sourceAttribution: "Garmin Connect · Forerunner 265",
                sport: .run,
                headline: "10.00 km"
            ),
            TrainWorkoutRow(
                id: "workout-2",
                title: "Ride · 25.40 km",
                detail: "18/12/2026 · 1h 5m · avg 138 bpm",
                sourceAttribution: "Strava",
                sport: .ride,
                headline: "25.40 km"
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
            volumeUnit: "km",
            formText: "Form −7: fitness minus fatigue.",
            days: sampleDays,
            today: "2026-12-21"
        ),
        pendingProposal: proposal,
        pendingProposalCount: 1,
        generateButtonTitle: "Regenerate plan"
    )

    /// Eight invented weeks with nights and weigh-ins missing, so the gaps show.
    static let sampleDays: [DailySummary] = {
        let entries = (0..<56).map { back in
            let date = HealthTrend.shift("2026-12-21", by: -back)
            let sleep = back % 9 == 4 || back % 9 == 5 ? "null" : "\(25_200 + (back * 977) % 5_400)"
            let hrv = back % 11 == 6 ? "null" : "\(55 + (back * 7) % 17)"
            let weight = back % 3 == 0 || back < 3 ? "\(72.0 + Double(back) / 40)" : "null"
            return "{\"date\": \"\(date)\", \"sleepS\": \(sleep), \"restingHr\": null, "
                + "\"hrvMs\": \(hrv), \"steps\": null, \"activeEnergyKJ\": null, "
                + "\"weightKg\": \(weight), \"load\": 0, \"readiness\": null}"
        }
        let json = "[\(entries.joined(separator: ","))]"
        return (try? StrictJSONDecoder().decode([DailySummary].self, from: Data(json.utf8))) ?? []
    }()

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
    TrainPreviewHost(state: .content(TrainPreviewData.noPlanContent, isStale: false), mode: .light)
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
