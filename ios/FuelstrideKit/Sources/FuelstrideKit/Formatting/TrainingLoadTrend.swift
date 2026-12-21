import Foundation

/// One dated value in a training load trend.
public struct TrainingLoadTrendPoint: Equatable, Sendable {
    public let date: String
    public let value: Double

    public init(date: String, value: Double) {
        self.date = date
        self.value = value
    }
}

/// Display-only fitness and fatigue series derived from server-computed daily loads.
///
/// `GET /v1/insights/training` currently carries weekly load only, so Train draws the documented
/// 7-day (fatigue) and 42-day (fitness) exponentially weighted load from `DailySummary.load`
/// (decision D-20). The result never feeds a plan, readiness score or recommendation.
public enum TrainingLoadTrend {
    public static let fatigueTimeConstantDays: Double = 7
    public static let fitnessTimeConstantDays: Double = 42

    /// Returns the fitness (42-day) and fatigue (7-day) EWMA series, sorted by date.
    public static func fitnessFatigue(
        from days: [DailySummary]
    ) -> (fitness: [TrainingLoadTrendPoint], fatigue: [TrainingLoadTrendPoint]) {
        let sorted = days.sorted { $0.date < $1.date }
        return (
            series(sorted, timeConstantDays: fitnessTimeConstantDays),
            series(sorted, timeConstantDays: fatigueTimeConstantDays)
        )
    }

    private static func series(
        _ days: [DailySummary],
        timeConstantDays: Double
    ) -> [TrainingLoadTrendPoint] {
        guard !days.isEmpty else { return [] }
        let alpha = 1 - exp(-1 / timeConstantDays)
        var value = 0.0
        return days.map { day in
            value += alpha * (day.load - value)
            return TrainingLoadTrendPoint(date: day.date, value: value)
        }
    }
}
