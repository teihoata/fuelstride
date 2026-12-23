// Invented records read best a line or two each.
// swiftlint:disable multiline_arguments
import Foundation
import Testing
@testable import FuelstrideKit

private typealias Fixture = ExportFixture

private func read(_ body: String, cutoff: Date? = nil) throws -> HealthExportData {
    let url = try Fixture.export(body)
    defer { try? FileManager.default.removeItem(at: url) }
    return try HealthExportReader.read(url: url, cutoff: cutoff, calendar: auckland)
}

private var auckland: Calendar {
    var calendar = Calendar(identifier: .gregorian)
    calendar.timeZone = TimeZone(identifier: "Pacific/Auckland") ?? .current
    return calendar
}

private func metrics(_ data: HealthExportData, _ kind: HealthMetricKind) -> [HealthMetricRecord] {
    data.batch.metrics.filter { $0.kind == kind }
}

@Suite struct HealthExportValueTests {
    @Test func datesCarryTheirOwnOffset() {
        #expect(HealthExportValues.epoch("1970-01-01 13:00:00 +1300") == 0)
        #expect(HealthExportValues.epoch("2026-03-15 07:00:00 -0700") == 1_773_583_200)
        #expect(HealthExportValues.epoch("2024-02-29 00:00:00 +0000") == 1_709_164_800)
        #expect(HealthExportValues.epoch("2026-03-15T07:00:00Z") == nil)
        #expect(HealthExportValues.epoch(nil) == nil)
    }

    @Test func unitsFollowThePersonsSettings() {
        #expect(abs((HealthExportValues.kilocalories(418.4, unit: "kJ") ?? 0) - 100) < 0.001)
        #expect(HealthExportValues.kilocalories(100, unit: "Cal") == 100)
        #expect(HealthExportValues.metres(2, unit: "mi") == 3218.688)
        #expect(HealthExportValues.metres(1.5, unit: "km") == 1500)
        #expect(abs((HealthExportValues.kilograms(160, unit: "lb") ?? 0) - 72.5748) < 0.001)
        #expect(HealthExportValues.kilograms(1, unit: "furlong") == nil)
        #expect(HealthExportValues.fraction(0.21) == 0.21)
        #expect(HealthExportValues.fraction(21) == 0.21)
    }
}

@Suite struct HealthExportReaderTests {
    @Test func phoneAndWatchStepsAreNotAddedTogether() throws {
        let data = try read([
            // The same ten minutes, counted by both.
            Fixture.record("StepCount", value: "900", unit: "count",
                           start: "2026-12-01 08:00:00 +1300", end: "2026-12-01 08:10:00 +1300"),
            Fixture.record("StepCount", value: "1000", unit: "count",
                           start: "2026-12-01 08:00:00 +1300", end: "2026-12-01 08:10:00 +1300",
                           source: Fixture.phone),
            // Later in the hour, only the phone.
            Fixture.record("StepCount", value: "200", unit: "count",
                           start: "2026-12-01 08:30:00 +1300", end: "2026-12-01 08:35:00 +1300",
                           source: Fixture.phone)
        ].joined(separator: "\n"))
        let steps = metrics(data, .steps)
        #expect(steps.map(\.value) == [1200])
        #expect(steps.first?.sourceRecordId.hasPrefix("hour-steps-") == true)
    }

    @Test func energyIsSpreadOverHoursAndConvertedFromKilojoules() throws {
        let data = try read(
            Fixture.record("BasalEnergyBurned", value: "836.8", unit: "kJ",
                           start: "2026-12-01 08:30:00 +1300", end: "2026-12-01 09:30:00 +1300")
        )
        #expect(metrics(data, .restingEnergyKcal).map(\.value) == [100, 100])
    }

    @Test func heartRateIsOneAverageAnHour() throws {
        let data = try read([
            Fixture.record("HeartRate", value: "60", unit: "count/min", start: "2026-12-01 08:01:00 +1300"),
            Fixture.record("HeartRate", value: "80", unit: "count/min", start: "2026-12-01 08:59:00 +1300"),
            Fixture.record("HeartRate", value: "100", unit: "count/min", start: "2026-12-01 09:00:00 +1300")
        ].joined(separator: "\n"))
        #expect(metrics(data, .heartRate).map(\.value) == [70, 100])
    }

    @Test func otherMeasurementsKeepEachReading() throws {
        let start = "2026-12-01 07:00:00 +1300"
        let data = try read([
            Fixture.record("RestingHeartRate", value: "48", unit: "count/min", start: start),
            Fixture.record("HeartRateVariabilitySDNN", value: "65.5", unit: "ms", start: start),
            Fixture.record("VO2Max", value: "51.2", unit: "mL/min·kg", start: start),
            Fixture.record("BodyMass", value: "160", unit: "lb", start: start),
            Fixture.record("BodyFatPercentage", value: "0.18", unit: "%", start: start),
            Fixture.record("BloodGlucose", value: "5", unit: "mmol/L", start: start)
        ].joined(separator: "\n"))
        #expect(data.measurementCount == 5)
        #expect(metrics(data, .bodyFatFraction).first?.value == 0.18)
        #expect(abs((metrics(data, .bodyMassKg).first?.value ?? 0) - 72.57) < 0.01)
    }

    @Test func sleepIsOneSessionASourceANightForOldAndNewValues() throws {
        func stage(_ value: String, _ start: String, _ end: String, _ source: String = Fixture.watch) -> String {
            Fixture.record("SleepAnalysis", value: "HKCategoryValueSleepAnalysis\(value)",
                           start: start, end: end, source: source)
        }
        let data = try read([
            // Ends before midnight: HealthKit's rule puts it on the day it ends.
            stage("InBed", "2026-12-01 23:00:00 +1300", "2026-12-02 07:00:00 +1300", Fixture.phone),
            stage("AsleepCore", "2026-12-02 00:00:00 +1300", "2026-12-02 03:00:00 +1300"),
            stage("AsleepDeep", "2026-12-02 03:00:00 +1300", "2026-12-02 04:00:00 +1300"),
            stage("AsleepREM", "2026-12-02 04:00:00 +1300", "2026-12-02 05:00:00 +1300"),
            stage("Awake", "2026-12-02 05:00:00 +1300", "2026-12-02 06:00:00 +1300"),
            stage("Asleep", "2026-12-03 00:00:00 +1300", "2026-12-03 06:00:00 +1300", "Old Tracker")
        ].joined(separator: "\n"))
        #expect(data.batch.sleep.count == 3)
        #expect(data.nightCount == 2)
        let watch = data.batch.sleep.first { $0.sourceRecordId.hasSuffix(Fixture.watch) }
        #expect(watch?.stages == HealthSleepStages(awakeS: 3600, lightS: 10_800, deepS: 3600, remS: 3600))
        #expect(watch?.efficiencyPct == 83)
        #expect(data.batch.sleep.first { $0.sourceRecordId.hasSuffix(Fixture.phone) }?.stages == nil)
    }

    @Test func workoutsUseStatisticsAndFallBackToTheOldTotals() throws {
        let new = """
         <Workout workoutActivityType="HKWorkoutActivityTypeRunning" duration="30" durationUnit="min" \
        sourceName="Test &amp; Watch" startDate="2026-12-01 07:00:00 +1300" endDate="2026-12-01 07:31:00 +1300">
          <MetadataEntry key="HKIndoorWorkout" value="0"/>
          <WorkoutStatistics type="HKQuantityTypeIdentifierActiveEnergyBurned" sum="1255.2" unit="kJ"/>
          <WorkoutStatistics type="HKQuantityTypeIdentifierDistanceWalkingRunning" sum="3.1" unit="mi"/>
          <WorkoutStatistics type="HKQuantityTypeIdentifierHeartRate" average="150" maximum="178" unit="count/min"/>
          <WorkoutRoute sourceName="Test Watch"><FileReference path="/workout-routes/a.gpx"/></WorkoutRoute>
         </Workout>
        """
        let old = """
         <Workout workoutActivityType="HKWorkoutActivityTypeCycling" duration="60" durationUnit="min" \
        totalDistance="20" totalDistanceUnit="km" totalEnergyBurned="400" totalEnergyBurnedUnit="Cal" \
        sourceName="Old Watch" startDate="2020-05-01 17:00:00 +1200" endDate="2020-05-01 18:00:00 +1200"/>
        """
        let data = try read(new + "\n" + old)
        #expect(data.workoutCount == 2)
        let ride = try #require(data.batch.workouts.first)
        #expect(ride.activity == .cycling)
        #expect(ride.distanceM == 20_000)
        #expect(ride.activeEnergyKcal == 400)
        let run = try #require(data.batch.workouts.last)
        #expect(run.activity == .running)
        #expect(run.durationS == 1800)
        #expect(run.originApp == "Test & Watch")
        #expect(abs((run.distanceM ?? 0) - 4988.97) < 0.01)
        #expect(abs((run.activeEnergyKcal ?? 0) - 300) < 0.001)
        #expect(run.avgHeartRateBpm == 150)
        #expect(run.maxHeartRateBpm == 178)
    }

    @Test func nestedRecordsClinicalRecordsAndOddTextAreSkipped() throws {
        let nested = Fixture.record("StepCount", value: "5", unit: "count", start: "2026-12-01 07:00:00 +1300")
        let data = try read("""
         <!-- a > comment -->
         <![CDATA[ <Record type="x"/> ]]>
         <Correlation type="c">\(nested)</Correlation>
         <ClinicalRecord type="Condition" sourceName="Clinic" sourceURL="x" resourceFilePath="/a.json"/>
         <Record type="HKQuantityTypeIdentifierStepCount" sourceName="Zoë's “Watch” > 2" value="7" \
        startDate="2026-12-01 07:00:00 +1300" endDate="2026-12-01 07:01:00 +1300">
          <MetadataEntry key="note" value="a &#x3E; b"/>
         </Record>
        """)
        #expect(metrics(data, .steps).map(\.value) == [7])
        #expect(data.batch.recordCount == 1)
    }

    @Test func theCutoffLeavesOlderDataOut() throws {
        let body = [
            Fixture.record("BodyMass", value: "70", unit: "kg", start: "2025-01-01 07:00:00 +1300"),
            Fixture.record("BodyMass", value: "71", unit: "kg", start: "2026-12-01 07:00:00 +1300")
        ].joined(separator: "\n")
        let now = Date(timeIntervalSince1970: 1_797_900_000)
        let cutoff = HealthExportPeriod.last90Days.cutoff(now: now, calendar: auckland)
        #expect(try read(body, cutoff: cutoff).measurementCount == 1)
        #expect(try read(body).measurementCount == 2)
        #expect(HealthExportPeriod.everything.cutoff(now: now, calendar: auckland) == nil)
    }

    @Test func idsAreStableAcrossExportsAndUnitSettings() throws {
        let start = "2026-12-01 07:00:00 +1300"
        let kilograms = try read(Fixture.record("BodyMass", value: "70", unit: "kg", start: start))
        let pounds = try read([
            Fixture.record("BodyMass", value: "154.32", unit: "lb", start: start),
            Fixture.record("BodyMass", value: "153", unit: "lb", start: "2026-12-02 07:00:00 +1300")
        ].joined(separator: "\n"))
        #expect(pounds.batch.metrics.first?.sourceRecordId == kilograms.batch.metrics.first?.sourceRecordId)
    }

    @Test func translatedNamesStoredEntriesAndClinicalDocumentsAreHandled() throws {
        let body = Fixture.record("BodyMass", value: "70", unit: "kg", start: "2026-12-01 07:00:00 +1300")
        let url = try Fixture.zip([
            ("exportación/export_cda.xml", "<?xml version=\"1.0\"?><ClinicalDocument></ClinicalDocument>"),
            ("exportación/exportar.xml", Fixture.document(body))
        ], deflate: false)
        defer { try? FileManager.default.removeItem(at: url) }
        #expect(try HealthExportReader.read(url: url, cutoff: nil).measurementCount == 1)
    }

    @Test func wrongAndBrokenFilesSayWhy() throws {
        func failure(_ url: URL, maxBytes: UInt64 = HealthExportReader.maxUnzippedBytes) -> HealthExportError? {
            defer { try? FileManager.default.removeItem(at: url) }
            do {
                _ = try HealthExportReader.read(url: url, cutoff: nil, maxBytes: maxBytes)
                return nil
            } catch {
                return error as? HealthExportError
            }
        }
        #expect(failure(try Fixture.write(Data("not a zip at all, just words".utf8))) == .notAZip)
        #expect(failure(try Fixture.write(Data())) == .notAZip)
        #expect(failure(try Fixture.zip([("notes.txt", "hello")])) == .notAHealthExport)
        #expect(failure(try Fixture.zip([("a.xml", "<gpx></gpx>")])) == .notAHealthExport)
        let good = try Fixture.export(Fixture.record("StepCount", value: "1", start: "2026-12-01 07:00:00 +1300"))
        let data = try Data(contentsOf: good)
        #expect(failure(try Fixture.write(Data(data.prefix(data.count / 2)))) == .damaged)
        #expect(failure(good, maxBytes: 100) == .tooLarge)
    }

    @Test func nothingFoundIsEmptyNotAnError() throws {
        #expect(try read("").isEmpty)
    }

    @Test func chunkBoundariesDoNotMatter() throws {
        let xml = Array(Fixture.document(
            Fixture.record("BodyMass", value: "70", unit: "kg", start: "2026-12-01 07:00:00 +1300")
        ).utf8)
        for size in [1, 3, 7] {
            var scanner = XMLTagScanner()
            var names: [String] = []
            for start in stride(from: 0, to: xml.count, by: size) {
                let piece = Array(xml[start..<min(start + size, xml.count)])
                try piece.withUnsafeBufferPointer { try scanner.feed($0) { names.append($0.name) } }
            }
            #expect(names == ["HealthData", "ExportDate", "Me", "Record", "HealthData"])
        }
    }
}
// swiftlint:enable multiline_arguments
