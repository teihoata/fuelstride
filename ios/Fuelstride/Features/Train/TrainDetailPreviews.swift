import FuelstrideDesign
import FuelstrideKit
import SwiftUI

enum TrainDetailPreviewData {
    static let planned = PlannedWorkoutDetailContent(
        id: "planned-1",
        title: "Threshold intervals",
        dateText: "22/12/2026",
        summaryText: "Run · 50 min · Threshold",
        purpose: "Build lactate threshold",
        intensityLabel: "Threshold",
        statusLabel: "Planned",
        steps: [
            PlannedStepRow(
                id: 0,
                title: "Threshold intervals",
                detail: "4 × · 8 min · 1.60 km · Target 4:20-4:30 /km"
            ),
            PlannedStepRow(
                id: 1,
                title: "Easy warm-up",
                detail: "15 min"
            )
        ],
        distanceM: nil,
        durationMinutes: 50,
        intensity: .threshold
    )

    static let workout = WorkoutDetailContent(
        id: "workout-1",
        title: "Run",
        subtitle: "20/12/2026 at 7:00 pm",
        sourceAttribution: "Garmin Connect · Forerunner 265",
        durationText: "52m",
        distanceText: "10.00 km",
        averageHeartRateText: "152 bpm",
        maxHeartRateText: "174 bpm",
        averagePowerText: "245 W",
        normalisedPowerText: "252 W",
        cadenceText: "176 spm",
        energyText: "2,600 kJ",
        elevationText: "85 m",
        loadText: "85",
        zoneSeconds: [600, 1200, 900, 300, 0],
        notes: "Felt strong on the hills.",
        distanceM: 10_000,
        durationS: 3120
    )

    static let workoutWithoutZones = WorkoutDetailContent(
        id: "workout-2",
        title: "Strength",
        subtitle: "19/12/2026 at 6:30 am",
        sourceAttribution: "Apple Health",
        durationText: "35m",
        distanceText: nil,
        averageHeartRateText: "118 bpm",
        maxHeartRateText: "141 bpm",
        averagePowerText: nil,
        normalisedPowerText: nil,
        cadenceText: nil,
        energyText: "980 kJ",
        elevationText: nil,
        loadText: nil,
        zoneSeconds: nil,
        notes: nil,
        durationS: 2100
    )
}

private struct PlannedDetailPreviewHost: View {
    let state: PlannedWorkoutDetailState
    let mode: PreviewMode

    var body: some View {
        NavigationStack {
            PlannedWorkoutDetailView(model: PlannedWorkoutDetailViewModel(previewState: state))
        }
        .fuelstrideScheme(mode.scheme)
        .dynamicTypeSize(mode.dynamicTypeSize)
    }
}

private struct WorkoutDetailPreviewHost: View {
    let state: WorkoutDetailState
    let mode: PreviewMode

    var body: some View {
        NavigationStack {
            WorkoutDetailView(model: WorkoutDetailViewModel(previewState: state))
        }
        .fuelstrideScheme(mode.scheme)
        .dynamicTypeSize(mode.dynamicTypeSize)
    }
}

#Preview("Planned workout · Loading · Light") {
    PlannedDetailPreviewHost(state: .loading, mode: .light)
}

#Preview("Planned workout · Content · Light") {
    PlannedDetailPreviewHost(state: .content(TrainDetailPreviewData.planned), mode: .light)
}

#Preview("Planned workout · Content · Dark") {
    PlannedDetailPreviewHost(state: .content(TrainDetailPreviewData.planned), mode: .dark)
}

#Preview("Planned workout · Content · Largest text") {
    PlannedDetailPreviewHost(state: .content(TrainDetailPreviewData.planned), mode: .largestText)
}

#Preview("Planned workout · Empty · Light") {
    PlannedDetailPreviewHost(state: .empty, mode: .light)
}

#Preview("Planned workout · Offline error · Light") {
    PlannedDetailPreviewHost(state: .error(.offline), mode: .light)
}

#Preview("Planned workout · API error · Light") {
    PlannedDetailPreviewHost(
        state: .error(.api(APIError(code: .internalError, message: "The server is unavailable."))),
        mode: .light
    )
}

#Preview("Workout · Loading · Light") {
    WorkoutDetailPreviewHost(state: .loading, mode: .light)
}

#Preview("Workout · Content · Light") {
    WorkoutDetailPreviewHost(state: .content(TrainDetailPreviewData.workout), mode: .light)
}

#Preview("Workout · Content · Dark") {
    WorkoutDetailPreviewHost(state: .content(TrainDetailPreviewData.workout), mode: .dark)
}

#Preview("Workout · Content · Largest text") {
    WorkoutDetailPreviewHost(state: .content(TrainDetailPreviewData.workout), mode: .largestText)
}

#Preview("Workout · Content without zones · Light") {
    WorkoutDetailPreviewHost(state: .content(TrainDetailPreviewData.workoutWithoutZones), mode: .light)
}

#Preview("Workout · Empty · Light") {
    WorkoutDetailPreviewHost(state: .empty, mode: .light)
}

#Preview("Workout · Offline error · Light") {
    WorkoutDetailPreviewHost(state: .error(.offline), mode: .light)
}

#Preview("Workout · API error · Light") {
    WorkoutDetailPreviewHost(
        state: .error(.api(APIError(code: .internalError, message: "The server is unavailable."))),
        mode: .light
    )
}
