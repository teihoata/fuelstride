import Foundation

/// A finding's number: the figure itself and what stands beside it.
public struct ReviewFigureText: Equatable, Sendable {
    public let number: String
    public let unit: String?

    public init(_ figure: ReviewFigure) {
        let whole = Int(figure.value.rounded())
        switch figure.unit {
        case .sessions:
            number = "\(whole)"
            unit = figure.outOf.map { "of \($0)" } ?? ReviewText.plural(whole, "session")
        case .percentChange:
            number = ReviewText.signed(figure.value, "\(abs(whole))") + "%"
            unit = nil
        case .points:
            number = "\(whole)"
            unit = nil
        case .kgChange:
            number = ReviewText.signed(figure.value, ReviewText.oneDecimal(abs(figure.value)))
            unit = "kg"
        case .days:
            number = "\(whole)"
            unit = ReviewText.plural(whole, "day")
        case .cents:
            number = ReviewText.wholeDollars(whole)
            unit = nil
        }
    }

    public var text: String {
        [number, unit].compactMap { $0 }.joined(separator: " ")
    }
}

/// A small figure under the findings, as shown and as VoiceOver says it.
public struct ReviewTile: Equatable, Identifiable, Sendable {
    public let label: String
    public let value: String
    public let detail: String
    public let area: ReviewArea
    public let spoken: String

    public var id: String { label }
}

/// The review's numbers in words. The numbers and the sentences are the server's.
public enum ReviewText {
    static func signed(_ value: Double, _ text: String) -> String {
        if value > 0 { return "+\(text)" }
        return value < 0 ? "−\(text)" : text
    }

    static func plural(_ count: Int, _ noun: String) -> String {
        count == 1 ? noun : "\(noun)s"
    }

    static func oneDecimal(_ value: Double) -> String {
        String(format: "%.1f", locale: Locale(identifier: "en_US_POSIX"), value)
    }

    /// Whole dollars: a week's shopping is an estimate, and the server's sentence rounds it too.
    static func wholeDollars(_ cents: Int) -> String {
        "$\(Int((Double(cents) / 100).rounded()))"
    }

    public static func weekLabel(_ review: WeeklyReview) -> String {
        "Week of \((try? Formatters.formatDate(review.weekStart)) ?? review.weekStart)"
    }

    /// The numbers the findings have not already given. A zero is left out: it would only read as
    /// blame.
    public static func tiles(_ review: WeeklyReview) -> [ReviewTile] {
        let told = Set(review.findings.compactMap { $0.figure?.unit })
        return trainingTiles(review, told: told) + recoveryTiles(review, told: told) + foodTiles(review, told: told)
    }

    private static func trainingTiles(_ review: WeeklyReview, told: Set<ReviewUnit>) -> [ReviewTile] {
        var tiles: [ReviewTile] = []
        let count = review.training.recordedSessions
        if !told.contains(.sessions), count > 0 {
            tiles.append(ReviewTile(
                label: "Sessions",
                value: "\(count)",
                detail: "recorded",
                area: .training,
                spoken: "\(count) \(plural(count, "session")) recorded"
            ))
        }
        if review.training.minutes > 0,
           let time = try? Formatters.formatDuration(Double(review.training.minutes) * 60) {
            tiles.append(ReviewTile(
                label: "Time",
                value: time,
                detail: "in all",
                area: .training,
                spoken: "Training time \(time)"
            ))
        }
        if let fitness = review.fitness {
            let now = Int(fitness.fitness.rounded())
            let change = signed(fitness.fitnessChange, oneDecimal(abs(fitness.fitnessChange)))
            let fatigue = Int(fitness.fatigue.rounded())
            tiles.append(ReviewTile(
                label: "Fitness",
                value: "\(now)",
                detail: change,
                area: .training,
                spoken: "Fitness \(now), change \(change)"
            ))
            tiles.append(ReviewTile(
                label: "Fatigue",
                value: "\(fatigue)",
                detail: "7 days",
                area: .recovery,
                spoken: "Fatigue \(fatigue)"
            ))
        }
        return tiles
    }

    private static func recoveryTiles(_ review: WeeklyReview, told: Set<ReviewUnit>) -> [ReviewTile] {
        var tiles: [ReviewTile] = []
        if !told.contains(.points), let readiness = review.readiness {
            tiles.append(ReviewTile(
                label: "Readiness",
                value: "\(readiness.average)",
                detail: "average",
                area: .recovery,
                spoken: "Average readiness \(readiness.average) out of 100"
            ))
        }
        if let weight = review.weight {
            let kilograms = oneDecimal(weight.weightKg)
            let change = signed(weight.changeKg, oneDecimal(abs(weight.changeKg)))
            tiles.append(ReviewTile(
                label: "Weight",
                value: kilograms,
                detail: "kg, \(change)",
                area: .recovery,
                spoken: "Weight \(kilograms) kilograms, change \(change)"
            ))
        }
        return tiles
    }

    private static func foodTiles(_ review: WeeklyReview, told: Set<ReviewUnit>) -> [ReviewTile] {
        var tiles: [ReviewTile] = []
        let meals = review.meals.plannedMeals
        if !told.contains(.days), meals > 0 {
            tiles.append(ReviewTile(
                label: "Meals",
                value: "\(meals)",
                detail: "planned",
                area: .food,
                spoken: "\(meals) \(plural(meals, "meal")) planned"
            ))
        }
        if !told.contains(.cents), let groceries = review.groceries {
            let dollars = wholeDollars(groceries.cents)
            tiles.append(ReviewTile(
                label: "Groceries",
                value: dollars,
                detail: groceries.basis == .receipts ? "receipts" : "estimate",
                area: .food,
                spoken: "Groceries about \(dollars)"
            ))
        }
        return tiles
    }
}

/// Last week's review as Today points to it, until it is opened on this phone.
public struct ReviewCard: Equatable, Sendable {
    public let eyebrow: String
    public let headline: String
    public let detail: String
    public let area: ReviewArea

    /// Nil once opened, and for a saved copy of an older week. `lastWeekStart` is the Monday before
    /// this week's.
    public init?(review: WeeklyReview?, openedWeek: String?, lastWeekStart: String) {
        guard let review, let first = review.findings.first,
              review.weekStart == lastWeekStart, review.weekStart > (openedWeek ?? "")
        else {
            return nil
        }
        eyebrow = ReviewText.weekLabel(review)
        headline = first.title
        detail = first.detail
        area = first.area
    }
}

/// Which week's review was last opened, kept on this phone: opening one changes nothing on the
/// server.
public protocol ReviewMarks: Sendable {
    func openedWeek() -> String?
    func markOpened(_ weekStart: String)
}

public struct DefaultsReviewMarks: ReviewMarks {
    private let suiteName: String?
    private let key = "review.openedWeek"

    public init(suiteName: String? = nil) {
        self.suiteName = suiteName
    }

    private var defaults: UserDefaults {
        suiteName.flatMap(UserDefaults.init(suiteName:)) ?? .standard
    }

    public func openedWeek() -> String? {
        defaults.string(forKey: key)
    }

    /// Looking back at an older week does not bring the newest one back to Today.
    public func markOpened(_ weekStart: String) {
        guard weekStart > (openedWeek() ?? "") else { return }
        defaults.set(weekStart, forKey: key)
    }
}
