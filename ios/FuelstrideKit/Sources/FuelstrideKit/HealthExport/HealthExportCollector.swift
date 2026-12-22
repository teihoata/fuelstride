import Foundation

/// What was read from an export for the chosen period.
public struct HealthExportData: Equatable, Sendable {
    public var batch: HealthChangeBatch
    /// The first and last instant of anything read.
    public var firstDate: Date?
    public var lastDate: Date?

    public var workoutCount: Int { batch.workouts.count }
    /// Nights with sleep, counting a night two trackers both recorded once.
    public var nightCount: Int
    public var measurementCount: Int { batch.metrics.count }
    public var isEmpty: Bool { batch.recordCount == 0 }
}

/// Turns the tags of `export.xml` into the plain records the HealthKit sync also produces.
///
/// Raw samples are never kept. Steps and energy are summed into ten-minute slices per source, and
/// for each slice the source with the most wins, so an iPhone and a Watch that both counted the
/// same walk are not added together. What grows with the file is bounded by the years it covers,
/// not by how many records it has.
struct HealthExportCollector {
    private static let slicesPerHour = 6
    private static let sliceSeconds = 600.0

    private struct HourKey: Hashable {
        let kind: HealthMetricKind
        let hour: Int
        let source: Int
    }

    private struct NightKey: Hashable {
        let source: Int
        let day: Date
    }

    private struct PendingWorkout {
        var record: HealthWorkoutRecord
        var statDistanceM: Double?
        var statEnergyKcal: Double?
    }

    private let cutoff: Double?
    private let calendar: Calendar
    private var sourceNames: [String] = []
    private var sourceIndexes: [String: Int] = [:]
    private var slices: [HourKey: [Float]] = [:]
    private var heartRate: [Int: (sum: Double, samples: Int)] = [:]
    private var samples: [String: HealthMetricRecord] = [:]
    private var sleep: [NightKey: [HealthSleepSegment]] = [:]
    private var workouts: [String: HealthWorkoutRecord] = [:]
    private var pending: PendingWorkout?
    private var depth = 0
    private var first: Double?
    private var last: Double?
    private(set) var sawHealthData = false

    init(cutoff: Date?, calendar: Calendar) {
        self.cutoff = cutoff?.timeIntervalSince1970
        self.calendar = calendar
    }

    mutating func handle(_ tag: XMLTagScanner.Tag) {
        if tag.isClosing {
            depth -= 1
            if depth == 1, pending != nil, tag.name == "Workout" { finishWorkout() }
            return
        }
        let level = depth
        if !tag.isSelfClosing { depth += 1 }
        let name = tag.name
        switch (level, name) {
        case (0, "HealthData"):
            sawHealthData = true
        // Records inside a Workout or Correlation are repeated at the top level.
        case (1, "Record"):
            record(tag.attributes())
        case (1, "Workout"):
            startWorkout(tag.attributes())
            if tag.isSelfClosing { finishWorkout() }
        case (2, "WorkoutStatistics"):
            if pending != nil { statistic(tag.attributes()) }
        default:
            break
        }
    }

    private static let cumulative: [String: HealthMetricKind] = [
        "HKQuantityTypeIdentifierStepCount": .steps,
        "HKQuantityTypeIdentifierActiveEnergyBurned": .activeEnergyKcal,
        "HKQuantityTypeIdentifierBasalEnergyBurned": .restingEnergyKcal
    ]

    private static let discrete: [String: HealthMetricKind] = [
        "HKQuantityTypeIdentifierRestingHeartRate": .restingHeartRate,
        "HKQuantityTypeIdentifierHeartRateVariabilitySDNN": .hrvSDNN,
        "HKQuantityTypeIdentifierVO2Max": .vo2Max,
        "HKQuantityTypeIdentifierBodyMass": .bodyMassKg,
        "HKQuantityTypeIdentifierBodyFatPercentage": .bodyFatFraction
    ]

    private static let sleepStages: [String: HealthSleepStage] = [
        "HKCategoryValueSleepAnalysisInBed": .inBed,
        "HKCategoryValueSleepAnalysisAwake": .awake,
        // Before iOS 16 there was one "Asleep" value.
        "HKCategoryValueSleepAnalysisAsleep": .light,
        "HKCategoryValueSleepAnalysisAsleepUnspecified": .light,
        "HKCategoryValueSleepAnalysisAsleepCore": .light,
        "HKCategoryValueSleepAnalysisAsleepDeep": .deep,
        "HKCategoryValueSleepAnalysisAsleepREM": .rem
    ]

    private struct Span {
        let start: Double
        let end: Double
        let source: String
    }

    private mutating func record(_ attributes: [String: String]) {
        guard let type = attributes["type"],
              let start = HealthExportValues.epoch(attributes["startDate"]),
              let end = HealthExportValues.epoch(attributes["endDate"]),
              end >= start
        else { return }
        if let cutoff, end < cutoff { return }
        let span = Span(start: start, end: end, source: attributes["sourceName"] ?? "")
        if type == "HKCategoryTypeIdentifierSleepAnalysis" {
            sleepRecord(attributes["value"], span: span)
        } else if let value = HealthExportValues.number(attributes["value"]), value >= 0 {
            quantity(type, value: value, unit: attributes["unit"], span: span)
        }
    }

    private mutating func sleepRecord(_ value: String?, span: Span) {
        guard let value, let stage = Self.sleepStages[value] else { return }
        let end = Date(timeIntervalSince1970: span.end)
        let key = NightKey(
            source: index(of: span.source),
            day: HealthSleepAggregator.dayStart(for: end, calendar: calendar)
        )
        sleep[key, default: []].append(
            HealthSleepSegment(
                sourceName: span.source,
                start: Date(timeIntervalSince1970: span.start),
                end: end,
                stage: stage
            )
        )
        note(span.start, span.end)
    }

    private mutating func quantity(_ type: String, value: Double, unit: String?, span: Span) {
        if let kind = Self.cumulative[type] {
            let converted = kind == .steps ? value : HealthExportValues.kilocalories(value, unit: unit)
            guard let converted else { return }
            add(converted, kind: kind, source: index(of: span.source), start: span.start, end: span.end)
        } else if type == "HKQuantityTypeIdentifierHeartRate" {
            let hour = HealthHourly.hourStart(span.start)
            let old = heartRate[hour] ?? (0, 0)
            heartRate[hour] = (old.sum + value, old.samples + 1)
        } else if let kind = Self.discrete[type] {
            guard let converted = Self.canonical(value, unit: unit, kind: kind) else { return }
            let id = Self.recordID(kind.rawValue, span.start, span.end, span.source)
            samples[id] = HealthMetricRecord(
                sourceRecordId: id,
                kind: kind,
                value: converted,
                start: Date(timeIntervalSince1970: span.start),
                end: Date(timeIntervalSince1970: span.end)
            )
        } else {
            return
        }
        note(span.start, span.end)
    }

    private static func canonical(_ value: Double, unit: String?, kind: HealthMetricKind) -> Double? {
        switch kind {
        case .bodyMassKg: HealthExportValues.kilograms(value, unit: unit)
        case .bodyFatFraction: HealthExportValues.fraction(value)
        default: value
        }
    }

    /// An export has no UUIDs, so a record's id comes from the fields that don't change between
    /// exports. The value is left out: it is written in the person's current units.
    private static func recordID(_ kind: String, _ start: Double, _ end: Double, _ source: String) -> String {
        let key = "\(kind)|\(Int(start))|\(Int(end))|\(source)"
        return "export-\(Int(start))-" + StableHash.hex(StableHash.fnv1a64(key))
    }

    private mutating func index(of source: String) -> Int {
        if let index = sourceIndexes[source] { return index }
        sourceNames.append(source)
        sourceIndexes[source] = sourceNames.count - 1
        return sourceNames.count - 1
    }

    /// Spreads a sample over the ten-minute slices it covers, in proportion to the time in each.
    private mutating func add(_ value: Double, kind: HealthMetricKind, source: Int, start: Double, end: Double) {
        let duration = end - start
        var from = start
        repeat {
            let sliceEnd = ((from / Self.sliceSeconds).rounded(.down) + 1) * Self.sliceSeconds
            let to = min(end, sliceEnd)
            // Samples longer than a day are not real; count them where they start.
            let whole = duration <= 0 || duration > 86_400
            let share = whole ? value : value * (to - from) / duration
            let hour = HealthHourly.hourStart(from)
            let slot = Int((from - Double(hour)) / Self.sliceSeconds)
            slices[HourKey(kind: kind, hour: hour, source: source), default: Self.emptyHour][slot] += Float(share)
            if whole { return }
            from = to
        } while from < end
    }

    private static var emptyHour: [Float] { [Float](repeating: 0, count: slicesPerHour) }

    private mutating func note(_ start: Double, _ end: Double) {
        first = min(first ?? start, start)
        last = max(last ?? end, end)
    }

    private static let activities: [String: HealthActivity] = [
        "Running": .running,
        "Walking": .walking,
        "Hiking": .hiking,
        "Cycling": .cycling,
        "Swimming": .swimming,
        "Rowing": .rowing,
        "TraditionalStrengthTraining": .strengthTraining,
        "FunctionalStrengthTraining": .functionalStrengthTraining,
        "HighIntensityIntervalTraining": .hiit,
        "Yoga": .yoga,
        "Pilates": .pilates,
        "CrossTraining": .crossTraining,
        "CrossCountrySkiing": .crossCountrySkiing,
        "DownhillSkiing": .downhillSkiing,
        "Snowboarding": .snowboarding,
        "PaddleSports": .paddling,
        "Tennis": .tennis,
        "Basketball": .basketball,
        "Soccer": .soccer,
        "AmericanFootball": .football,
        "Rugby": .rugby
    ]

    private mutating func startWorkout(_ attributes: [String: String]) {
        pending = nil
        guard let type = attributes["workoutActivityType"],
              let start = HealthExportValues.epoch(attributes["startDate"]),
              let end = HealthExportValues.epoch(attributes["endDate"]),
              end >= start
        else { return }
        if let cutoff, end < cutoff { return }
        let activity = Self.activities[type.replacingOccurrences(of: "HKWorkoutActivityType", with: "")] ?? .other
        let source = attributes["sourceName"] ?? ""
        // Older exports keep the totals on the Workout itself.
        let distance = HealthExportValues.number(attributes["totalDistance"]).flatMap {
            HealthExportValues.metres($0, unit: attributes["totalDistanceUnit"])
        }
        let energy = HealthExportValues.number(attributes["totalEnergyBurned"]).flatMap {
            HealthExportValues.kilocalories($0, unit: attributes["totalEnergyBurnedUnit"])
        }
        let duration = HealthExportValues.number(attributes["duration"]).flatMap {
            HealthExportValues.seconds($0, unit: attributes["durationUnit"])
        }
        pending = PendingWorkout(
            record: HealthWorkoutRecord(
                sourceRecordId: Self.recordID(type, start, end, source),
                activity: activity,
                start: Date(timeIntervalSince1970: start),
                end: Date(timeIntervalSince1970: end),
                durationS: duration,
                // A total of zero in the old attributes means none was recorded.
                distanceM: distance.flatMap { $0 > 0 ? $0 : nil },
                activeEnergyKcal: energy.flatMap { $0 > 0 ? $0 : nil },
                originApp: source
            )
        )
    }

    private mutating func statistic(_ attributes: [String: String]) {
        guard let type = attributes["type"] else { return }
        let unit = attributes["unit"]
        let sum = HealthExportValues.number(attributes["sum"])
        if type == "HKQuantityTypeIdentifierActiveEnergyBurned" {
            pending?.statEnergyKcal = sum.flatMap { HealthExportValues.kilocalories($0, unit: unit) }
        } else if type.hasPrefix("HKQuantityTypeIdentifierDistance"), let sum {
            let metres = HealthExportValues.metres(sum, unit: unit)
            // A triathlon has one per discipline; a single sport has one.
            if let metres, let total = pending?.statDistanceM {
                pending?.statDistanceM = total + metres
            } else if let metres {
                pending?.statDistanceM = metres
            }
        } else if type == "HKQuantityTypeIdentifierHeartRate" {
            pending?.record.avgHeartRateBpm = HealthExportValues.number(attributes["average"])
            pending?.record.maxHeartRateBpm = HealthExportValues.number(attributes["maximum"])
        }
    }

    private mutating func finishWorkout() {
        guard var workout = pending else { return }
        pending = nil
        workout.record.distanceM = workout.statDistanceM ?? workout.record.distanceM
        workout.record.activeEnergyKcal = workout.statEnergyKcal ?? workout.record.activeEnergyKcal
        workouts[workout.record.sourceRecordId] = workout.record
        note(workout.record.start.timeIntervalSince1970, workout.record.end.timeIntervalSince1970)
    }

    /// The records, oldest first, so a partial upload has whole early history.
    func finish() -> HealthExportData {
        var hourly: [HealthMetricKind: [Int: [Float]]] = [:]
        for (key, values) in slices {
            var best = hourly[key.kind]?[key.hour] ?? Self.emptyHour
            for slot in 0..<Self.slicesPerHour {
                best[slot] = max(best[slot], values[slot])
            }
            hourly[key.kind, default: [:]][key.hour] = best
        }
        var metrics = Array(samples.values)
        for (kind, hours) in hourly {
            for (hour, values) in hours {
                let total = values.reduce(0) { $0 + Double($1) }
                metrics.append(HealthHourly.record(kind, hourStart: hour, value: total))
            }
        }
        for (hour, value) in heartRate {
            let average = value.sum / Double(value.samples)
            metrics.append(HealthHourly.record(.heartRate, hourStart: hour, value: average))
        }
        let sessions = sleep.compactMap { key, segments in
            HealthSleepAggregator.session(segments, sourceName: sourceNames[key.source], dayStart: key.day)
        }
        var data = HealthExportData(batch: HealthChangeBatch(), nightCount: Set(sleep.keys.map(\.day)).count)
        data.batch.workouts = workouts.values.sorted {
            ($0.start, $0.sourceRecordId) < ($1.start, $1.sourceRecordId)
        }
        data.batch.metrics = metrics.sorted { ($0.start, $0.sourceRecordId) < ($1.start, $1.sourceRecordId) }
        data.batch.sleep = sessions.sorted { ($0.start, $0.sourceRecordId) < ($1.start, $1.sourceRecordId) }
        data.firstDate = first.map(Date.init(timeIntervalSince1970:))
        data.lastDate = last.map(Date.init(timeIntervalSince1970:))
        return data
    }
}
