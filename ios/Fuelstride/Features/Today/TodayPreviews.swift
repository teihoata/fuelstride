import FuelstrideDesign
import FuelstrideKit
import SwiftUI

private enum TodayPreviewData {
    static let full = TodayContent(
        dateText: "21/12/2026",
        greeting: "Good morning, Alex",
        readiness: .scored(score: 78, drivers: [
            TodayReadinessDriver(key: .hrv, title: "HRV", detail: "62 ms", contribution: 15),
            TodayReadinessDriver(
                key: .restingHr,
                title: "Resting heart rate",
                detail: "48 bpm",
                contribution: 10
            ),
            TodayReadinessDriver(key: .sleep, title: "Sleep", detail: "8h", contribution: 8),
            TodayReadinessDriver(key: .load, title: "Recent load", detail: "85 load", contribution: -5)
        ]),
        workout: TodayWorkout(
            plannedWorkoutId: "planned-1",
            title: "Threshold intervals",
            subtitle: "Run · 50 min · Threshold",
            statusLabel: "Planned",
            sourceAttribution: nil,
            canMarkDone: true,
            canSkip: true,
            isUpdating: false
        ),
        fuel: TodayFuel(
            targets: TodayFuelTargets(
                dayTypeLabel: "Hard day targets",
                energyText: "11,500 kJ",
                fibreText: "35 g fibre",
                fluidText: "3000 ml fluid",
                proteinG: 135,
                carbsG: 420,
                fatG: 95
            ),
            meals: [
                TodayMeal(
                    id: "breakfast",
                    slotLabel: "Breakfast",
                    title: "Overnight oats with berries",
                    detailText: "1 serving · 1,850 kJ"
                ),
                TodayMeal(
                    id: "snack",
                    slotLabel: "Snack",
                    title: "Overnight oats with berries",
                    detailText: "1 serving · 1,850 kJ"
                )
            ],
            mealsMessage: nil
        ),
        pendingProposalCount: 1,
        pendingProposalMessage: "A four-week threshold block with a cutback week. Review it in Train.",
        syncText: "Last sync 21/12/2026 at 6:00 pm"
    )

    static let insufficient = TodayContent(
        dateText: "21/12/2026",
        greeting: "Good morning",
        readiness: .insufficientData(missing: ["Sleep", "HRV"]),
        workout: nil,
        fuel: TodayFuel(
            targets: nil,
            meals: [],
            mealsMessage: "No meal plan yet."
        ),
        pendingProposalCount: 0,
        pendingProposalMessage: nil,
        syncText: "Not synced yet"
    )

    static let completed = TodayContent(
        dateText: "21/12/2026",
        greeting: "Good afternoon, Alex",
        readiness: .scored(score: 82, drivers: [
            TodayReadinessDriver(key: .hrv, title: "HRV", detail: "66 ms", contribution: 20),
            TodayReadinessDriver(key: .sleep, title: "Sleep", detail: "8h 20m", contribution: 14)
        ]),
        workout: TodayWorkout(
            plannedWorkoutId: "planned-1",
            title: "Threshold intervals",
            subtitle: "Completed: Run · 10.00 km · 52m",
            statusLabel: "Done",
            sourceAttribution: "Garmin Connect · Forerunner 265",
            canMarkDone: false,
            canSkip: false,
            isUpdating: false
        ),
        fuel: nil,
        pendingProposalCount: 0,
        pendingProposalMessage: nil,
        syncText: "Last sync 21/12/2026 at 2:15 pm"
    )
}

private struct TodayPreviewHost: View {
    let state: TodayScreenState
    let mode: PreviewMode

    var body: some View {
        NavigationStack {
            TodayScreen(model: TodayViewModel(previewState: state)) {}
        }
        .fuelstrideScheme(mode.scheme)
        .dynamicTypeSize(mode.dynamicTypeSize)
    }
}

#Preview("Today · Loading · Light") {
    TodayPreviewHost(state: .loading, mode: .light)
}

#Preview("Today · Content · Light") {
    TodayPreviewHost(state: .content(TodayPreviewData.full, isStale: false), mode: .light)
}

#Preview("Today · Content · Dark") {
    TodayPreviewHost(state: .content(TodayPreviewData.full, isStale: false), mode: .dark)
}

#Preview("Today · Content · Largest text") {
    TodayPreviewHost(state: .content(TodayPreviewData.full, isStale: false), mode: .largestText)
}

#Preview("Today · Content · Offline stale · Light") {
    TodayPreviewHost(state: .content(TodayPreviewData.full, isStale: true), mode: .light)
}

#Preview("Today · Content · Completed workout · Light") {
    TodayPreviewHost(state: .content(TodayPreviewData.completed, isStale: false), mode: .light)
}

#Preview("Today · Content · Not enough readiness data · Light") {
    TodayPreviewHost(state: .content(TodayPreviewData.insufficient, isStale: false), mode: .light)
}

#Preview("Today · Empty · Light") {
    TodayPreviewHost(state: .empty, mode: .light)
}

#Preview("Today · Offline error · Light") {
    TodayPreviewHost(state: .error(.offline), mode: .light)
}

#Preview("Today · API error · Light") {
    TodayPreviewHost(
        state: .error(.api(APIError(code: .internalError, message: "The server is unavailable."))),
        mode: .light
    )
}
