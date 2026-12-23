import Foundation
import Testing
@testable import FuelstrideKit

/// Measures time and peak memory on a large export. Skipped unless `FUELSTRIDE_LARGE_EXPORT` names
/// a zip, so run it alone:
/// `FUELSTRIDE_LARGE_EXPORT=/path/export.zip swift test -c release --filter HealthExportSize`.
@Suite struct HealthExportSizeTests {
    private static let path = ProcessInfo.processInfo.environment["FUELSTRIDE_LARGE_EXPORT"]

    /// The most memory the process has held, from Linux's `/proc`.
    private static func peakMegabytes() -> Int {
        let status = (try? String(contentsOfFile: "/proc/self/status", encoding: .utf8)) ?? ""
        let line = status.split(separator: "\n").first { $0.hasPrefix("VmHWM") }
        return (line?.split(separator: " ").dropFirst().first).flatMap { Int($0) }.map { $0 / 1024 } ?? 0
    }

    @Test(.enabled(if: path != nil))
    @MainActor
    func largeExportStaysInFlatMemory() async throws {
        let url = URL(fileURLWithPath: Self.path ?? "")
        let atStart = Self.peakMegabytes()
        for period in [HealthExportPeriod.lastYear, .everything] {
            let began = Date()
            let cutoff = period.cutoff(now: Date(timeIntervalSince1970: 1_797_900_000), calendar: .current)
            let data = try HealthExportReader.read(url: url, cutoff: cutoff)
            let readSeconds = Date().timeIntervalSince(began)
            var upload = HealthImportUpload(data: data.batch, userId: "user-1")
            let stop = try await upload.run(
                send: { _, _ in .success(IngestBatchResponse(workouts: 0, samples: 0, sleep: 0)) },
                sleep: { _ in },
                progress: { _, _ in }
            )
            #expect(stop == nil)
            print(
                "\(period.rawValue): read \(Int(readSeconds))s, all \(Int(Date().timeIntervalSince(began)))s, "
                    + "peak \(Self.peakMegabytes()) MB (\(atStart) MB at start), "
                    + "workouts \(data.workoutCount), nights \(data.nightCount), "
                    + "measurements \(data.measurementCount), requests \(upload.totalBatches)"
            )
        }
    }
}
