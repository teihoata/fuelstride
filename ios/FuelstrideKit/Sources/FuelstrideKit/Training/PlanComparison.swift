import Foundation

/// One calendar week of a proposed plan beside the same week of the current plan.
public struct PlanWeekChange: Equatable, Sendable, Identifiable {
    public let index: Int
    public let weekCount: Int
    public let focus: String
    public let before: [PlannedWorkout]
    public let after: [PlannedWorkout]
    public let beforeLoad: Double?
    public let afterLoad: Double
    /// Days whose sessions differ between the two plans.
    public let changedDates: [String]

    public var id: Int { index }
}

public enum PlanComparison {
    public static func weeks(current: TrainingPlan?, proposed: TrainingPlan) -> [PlanWeekChange] {
        let currentDays = current?.weeks.flatMap(\.days) ?? []
        let sorted = proposed.weeks.sorted { $0.index < $1.index }
        return sorted.enumerated().map { position, week in
            let monday = TrainDates.adding(days: position * 7, to: TrainDates.monday(of: proposed.startDate))
            let dates = Set(TrainDates.weekDates(containing: monday))
            let before = currentDays.filter { dates.contains($0.date) }.sorted { $0.date < $1.date }
            let after = week.days.sorted { $0.date < $1.date }
            let currentLoad = current?.weeks.first { candidate in
                candidate.days.contains { dates.contains($0.date) }
            }?.plannedLoad
            let changed = dates.sorted().filter { date in
                signature(before, on: date) != signature(after, on: date)
            }
            return PlanWeekChange(
                index: week.index,
                weekCount: sorted.count,
                focus: week.focus,
                before: before,
                after: after,
                beforeLoad: currentLoad,
                afterLoad: week.plannedLoad,
                changedDates: changed
            )
        }
    }

    /// The footnote on a proposal ticket, for example "2 changes across 1 week".
    public static func footnote(_ changes: [PlanWeekChange]) -> String {
        let days = changes.reduce(0) { $0 + $1.changedDates.count }
        let weeks = changes.filter { !$0.changedDates.isEmpty }.count
        guard days > 0 else { return "No sessions change" }
        let dayText = days == 1 ? "1 day changes" : "\(days) days change"
        return "\(dayText) across \(weeks == 1 ? "1 week" : "\(weeks) weeks")"
    }

    private static func signature(_ workouts: [PlannedWorkout], on date: String) -> [String] {
        workouts
            .filter { $0.date == date }
            .map { "\($0.sport.rawValue)|\($0.title)|\($0.durationMin)|\($0.intensity.rawValue)" }
            .sorted()
    }
}
