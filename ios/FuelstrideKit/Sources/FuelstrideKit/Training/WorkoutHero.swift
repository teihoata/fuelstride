import Foundation

/// The one number on a workout's hero: distance, or duration when there is no distance.
public struct WorkoutHero: Equatable, Sendable {
    public enum Kind: Equatable, Sendable {
        case distance
        case duration
    }

    public let kind: Kind
    public let text: String
    public let unit: String

    public init(kind: Kind, text: String, unit: String) {
        self.kind = kind
        self.text = text
        self.unit = unit
    }

    public static func make(distanceM: Double?, durationS: Double) -> WorkoutHero {
        if let distanceM, distanceM >= 1000 {
            let tenths = (distanceM / 100).rounded() / 10
            return WorkoutHero(kind: .distance, text: String(format: "%.1f", tenths), unit: "km")
        }
        if let distanceM, distanceM > 0 {
            return WorkoutHero(kind: .distance, text: "\(Int(distanceM.rounded()))", unit: "m")
        }
        let minutes = max(Int((durationS / 60).rounded()), 0)
        if minutes < 100 {
            return WorkoutHero(kind: .duration, text: "\(minutes)", unit: "min")
        }
        let clock = String(format: "%d:%02d", minutes / 60, minutes % 60)
        return WorkoutHero(kind: .duration, text: clock, unit: "h")
    }

    /// The distance of a planned session, known only when every step states one.
    public static func plannedDistanceM(steps: [WorkoutStep]) -> Double? {
        guard !steps.isEmpty, steps.allSatisfy({ ($0.distanceM ?? 0) > 0 }) else { return nil }
        return steps.reduce(0) { $0 + ($1.distanceM ?? 0) * Double(max($1.repeats ?? 1, 1)) }
    }
}

/// The heart-rate zone a planned intensity aims for, used for the hero card's edge.
public enum TrainIntensity {
    public static func zone(for intensity: WorkoutIntensity) -> Int? {
        switch intensity {
        case .recovery: 1
        case .easy: 2
        case .steady, .tempo: 3
        case .threshold: 4
        case .vo2: 5
        case .strength: nil
        }
    }
}

/// The order VoiceOver reads a hero in, highest first.
public enum HeroReadingOrder {
    public static let eyebrow = 3.0
    public static let headline = 2.0
    public static let chart = 1.0

    /// The hero's text summary, spoken before the bars are explored.
    public static func summary(eyebrow: String, statement: String, days: [SkylineDay]) -> String {
        let trained = days.filter { !$0.isRest }.count
        let rest = days.count - trained
        let sessions = trained == 1 ? "1 training day" : "\(trained) training days"
        let restText = rest == 1 ? "1 rest day" : "\(rest) rest days"
        return [eyebrow, statement, days.isEmpty ? nil : "\(sessions), \(restText)."]
            .compactMap { $0 }
            .filter { !$0.isEmpty }
            .map { $0.hasSuffix(".") ? String($0.dropLast()) : $0 }
            .joined(separator: ". ") + "."
    }
}
