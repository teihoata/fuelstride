import Foundation

/// How far back a weight, sleep or HRV trend looks.
public enum TrendRange: CaseIterable, Hashable, Sendable {
    case fourWeeks, threeMonths, year

    public var days: Int {
        switch self {
        case .fourWeeks: 28
        case .threeMonths: 91
        case .year: 365
        }
    }

    /// The short label on the range control.
    public var label: String {
        switch self {
        case .fourWeeks: "4 weeks"
        case .threeMonths: "3 months"
        case .year: "1 year"
        }
    }

    public var phrase: String {
        switch self {
        case .fourWeeks: "last 4 weeks"
        case .threeMonths: "last 3 months"
        case .year: "last year"
        }
    }
}

/// A measure from the daily summaries that Train charts.
public enum HealthMeasure: CaseIterable, Hashable, Sendable {
    case weight, sleep, hrv

    public var title: String {
        switch self {
        case .weight: "Weight"
        case .sleep: "Sleep"
        case .hrv: "Heart rate variability"
        }
    }

    /// How many recorded days, in the last year, make a trend worth drawing.
    var minimumDays: Int {
        self == .weight ? 2 : 7
    }

    var needsMoreMessage: String {
        switch self {
        case .weight: "Needs two weigh-ins."
        case .sleep: "Needs a week of sleep data."
        case .hrv: "Needs a week of HRV data."
        }
    }

    func noneMessage(in range: TrendRange) -> String {
        let what = switch self {
        case .weight: "No weigh-ins"
        case .sleep: "No sleep recorded"
        case .hrv: "No HRV recorded"
        }
        return "\(what) in the \(range.phrase)."
    }

    func value(of day: DailySummary) -> Double? {
        switch self {
        case .weight: day.weightKg
        case .sleep: day.sleepS.flatMap { $0 > 0 ? $0 : nil }
        case .hrv: day.hrvMs
        }
    }

    /// A value as written on the chart: "72.4 kg", "7 h 5 min", "62 ms".
    public func text(_ value: Double) -> String {
        switch self {
        case .weight:
            return "\(Self.oneDecimal(value)) kg"
        case .sleep:
            let (hours, minutes) = Self.hoursAndMinutes(value)
            return minutes == 0 ? "\(hours) h" : "\(hours) h \(minutes) min"
        case .hrv:
            return "\(Int(value.rounded())) ms"
        }
    }

    /// The same value as VoiceOver should say it.
    public func spoken(_ value: Double) -> String {
        switch self {
        case .weight:
            return "\(Self.oneDecimal(value)) kilograms"
        case .sleep:
            let (hours, minutes) = Self.hoursAndMinutes(value)
            let hourText = "\(hours) \(hours == 1 ? "hour" : "hours")"
            return minutes == 0 ? hourText : "\(hourText) \(minutes) \(minutes == 1 ? "minute" : "minutes")"
        case .hrv:
            return "\(Int(value.rounded())) milliseconds"
        }
    }

    private static func oneDecimal(_ value: Double) -> String {
        String(format: "%.1f", locale: Locale(identifier: "en_NZ"), value)
    }

    private static func hoursAndMinutes(_ seconds: Double) -> (Int, Int) {
        let minutes = Int((seconds / 60).rounded())
        return (minutes / 60, minutes % 60)
    }
}

/// One measure over one range, ready to draw: days without a value are left out, so they show
/// as gaps at their own place on the time axis.
public struct HealthTrend: Equatable, Sendable {
    public struct Point: Equatable, Sendable {
        /// Days after the first day of the range.
        public let position: Int
        public let date: String
        public let value: Double
    }

    public let measure: HealthMeasure
    public let points: [Point]
    /// How many days the range covers.
    public let span: Int
    public let firstDateText: String
    public let lastDateText: String
    /// Why there is no chart; nil when there is one.
    public let emptyMessage: String?
    public let spokenSummary: String

    public static func make(
        _ measure: HealthMeasure,
        range: TrendRange,
        days: [DailySummary],
        today: String
    ) -> HealthTrend {
        let first = shift(today, by: 1 - range.days)
        let recorded = days
            .compactMap { day in measure.value(of: day).map { (date: day.date, value: $0) } }
            .filter { $0.date <= today && $0.date >= shift(today, by: 1 - TrendRange.year.days) }
            .sorted { $0.date < $1.date }
        let points = recorded
            .filter { $0.date >= first }
            .map { Point(position: daysBetween(first, $0.date), date: $0.date, value: $0.value) }

        let empty: String? = if recorded.count < measure.minimumDays {
            measure.needsMoreMessage
        } else if points.isEmpty {
            measure.noneMessage(in: range)
        } else {
            nil
        }
        return HealthTrend(
            measure: measure,
            points: empty == nil ? points : [],
            span: range.days,
            firstDateText: dateText(first),
            lastDateText: dateText(today),
            emptyMessage: empty,
            spokenSummary: empty ?? summary(measure, range: range, points: points)
        )
    }

    private static func summary(_ measure: HealthMeasure, range: TrendRange, points: [Point]) -> String {
        let values = points.map(\.value)
        guard let low = values.min(), let high = values.max(), let latest = points.last else { return "" }
        return "\(measure.title), \(range.phrase). Recorded on \(points.count) of \(range.days) days. "
            + "Low \(measure.spoken(low)), high \(measure.spoken(high)), "
            + "latest \(measure.spoken(latest.value)) on \(dateText(latest.date))."
    }

    private static func dateText(_ localDate: String) -> String {
        (try? Formatters.formatDate(localDate)) ?? localDate
    }

    private static var calendar: Calendar {
        var calendar = Calendar(identifier: .gregorian)
        calendar.timeZone = TimeZone(secondsFromGMT: 0) ?? .current
        return calendar
    }

    private static func date(_ localDate: String) -> Date? {
        let parts = localDate.split(separator: "-").compactMap { Int($0) }
        guard parts.count == 3 else { return nil }
        return calendar.date(from: DateComponents(year: parts[0], month: parts[1], day: parts[2]))
    }

    /// The `LocalDate` a number of days after another.
    public static func shift(_ localDate: String, by days: Int) -> String {
        guard let start = date(localDate),
              let moved = calendar.date(byAdding: .day, value: days, to: start) else { return localDate }
        let parts = calendar.dateComponents([.year, .month, .day], from: moved)
        return String(format: "%04d-%02d-%02d", parts.year ?? 0, parts.month ?? 0, parts.day ?? 0)
    }

    private static func daysBetween(_ first: String, _ second: String) -> Int {
        guard let start = date(first), let end = date(second) else { return 0 }
        return calendar.dateComponents([.day], from: start, to: end).day ?? 0
    }
}

/// How the server's form figure reads.
public enum FitnessText {
    public static func form(_ value: Double) -> String {
        let rounded = Int(value.rounded())
        let signed = rounded > 0 ? "+\(rounded)" : rounded < 0 ? "−\(-rounded)" : "0"
        return "Form \(signed): fitness minus fatigue."
    }
}
