import Foundation
import FuelstrideKit
import Observation

/// Loads one completed workout for its detail screen.
@MainActor
@Observable
final class WorkoutDetailViewModel {
    private(set) var state: WorkoutDetailState

    let workoutId: String
    let service: (any TrainServicing)?
    var hasLoaded = false

    init(workoutId: String, service: any TrainServicing) {
        self.workoutId = workoutId
        self.service = service
        self.state = .loading
    }

    init(previewState: WorkoutDetailState) {
        self.workoutId = ""
        self.service = nil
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
        var settled = false
        for await update in service.workout(id: workoutId) {
            if case .loading = update { continue }
            settled = true
            apply(update)
        }
        if !settled {
            state = .empty
        }
    }

    private func apply(_ update: Loadable<Workout>) {
        switch update {
        case .loading, .refreshFailed:
            break
        case .empty:
            state = .empty
        case .error(let error):
            if case .api(let apiError) = error, apiError.code == .notFound {
                state = .empty
            } else {
                state = .error(error)
            }
        case .content(let workout, _):
            state = .content(makeContent(workout))
        }
    }

    private func makeContent(_ workout: Workout) -> WorkoutDetailContent {
        let subtitle = TrainingFormat.dateTimeText(workout.startTime)
            ?? TrainingFormat.localDate(fromISO: workout.startTime).map(TrainingFormat.dateText)
            ?? TrainingFormat.dateText(workout.startTime)
        return WorkoutDetailContent(
            id: workout.id,
            title: TrainingFormat.sportLabel(workout.sport),
            subtitle: subtitle,
            sourceAttribution: TrainingFormat.attribution(for: workout),
            durationText: TrainingFormat.durationText(seconds: workout.durationS),
            distanceText: workout.distanceM.map { TrainingFormat.distanceText(meters: $0) },
            averageHeartRateText: workout.avgHr.map { "\(TrainingFormat.number($0)) bpm" },
            maxHeartRateText: workout.maxHr.map { "\(TrainingFormat.number($0)) bpm" },
            averagePowerText: workout.avgPowerW.map { "\(TrainingFormat.number($0)) W" },
            normalisedPowerText: workout.normPowerW.map { "\(TrainingFormat.number($0)) W" },
            cadenceText: workout.avgCadence.map { "\(TrainingFormat.number($0)) spm" },
            energyText: workout.energyKJ.map {
                TrainingFormat.energyText(kilojoules: $0, unit: .kJ)
            },
            elevationText: workout.elevationGainM.map { "\(Int($0.rounded())) m" },
            loadText: workout.load.map { TrainingFormat.number($0) },
            zoneSeconds: workout.hrZoneSeconds,
            notes: workout.notes,
            distanceM: workout.distanceM,
            durationS: workout.durationS
        )
    }
}
