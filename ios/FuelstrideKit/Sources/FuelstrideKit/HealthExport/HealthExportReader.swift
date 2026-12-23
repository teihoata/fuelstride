import Foundation

/// How far back to import.
public enum HealthExportPeriod: String, CaseIterable, Equatable, Sendable {
    case last90Days
    case lastYear
    case everything

    public var title: String {
        switch self {
        case .last90Days: "Last 90 days"
        case .lastYear: "Last 12 months"
        case .everything: "Everything"
        }
    }

    public func cutoff(now: Date, calendar: Calendar) -> Date? {
        let days: Int
        switch self {
        case .last90Days: days = 90
        case .lastYear: days = 365
        case .everything: return nil
        }
        return calendar.date(byAdding: .day, value: -days, to: calendar.startOfDay(for: now))
    }
}

/// Reads an Apple Health `export.zip` on the phone, without unzipping it to disk.
public enum HealthExportReader {
    /// The most unzipped `export.xml` that will be read.
    public static let maxUnzippedBytes: UInt64 = 8 * 1024 * 1024 * 1024

    private static let sniffBytes: UInt64 = 1024 * 1024

    /// Checks that the file is a zip holding a Health export, quickly and without reading it all.
    public static func validate(url: URL) throws {
        let archive = try ZipArchive(url: url)
        defer { archive.close() }
        _ = try exportEntry(in: archive)
    }

    /// Reads the export. `progress` is the share read, 0 to 1. Stops with `CancellationError` when
    /// the task is cancelled.
    public static func read(
        url: URL,
        cutoff: Date?,
        calendar: Calendar = .current,
        maxBytes: UInt64 = maxUnzippedBytes,
        progress: (Double) -> Void = { _ in }
    ) throws -> HealthExportData {
        let archive = try ZipArchive(url: url)
        defer { archive.close() }
        let entry = try exportEntry(in: archive)
        guard entry.uncompressedSize <= maxBytes else { throw HealthExportError.tooLarge }

        var scanner = XMLTagScanner()
        var collector = HealthExportCollector(cutoff: cutoff, calendar: calendar)
        var done: UInt64 = 0
        var reported = 0.0
        try archive.read(entry, limit: maxBytes) { chunk in
            try Task.checkCancellation()
            try scanner.feed(chunk) { collector.handle($0) }
            done += UInt64(chunk.count)
            let share = min(1, Double(done) / Double(max(1, entry.uncompressedSize)))
            if share - reported >= 0.01 || share >= 1 {
                reported = share
                progress(share)
            }
            return true
        }
        guard collector.sawHealthData else { throw HealthExportError.notAHealthExport }
        return collector.finish()
    }

    /// The data file. Its name and folder are translated in some languages, so it is found by what
    /// it holds. `export_cda.xml` (clinical documents) is a different format and never matches.
    private static func exportEntry(in archive: ZipArchive) throws -> ZipEntry {
        let candidates = archive.entries
            .filter { $0.name.lowercased().hasSuffix(".xml") && !$0.name.hasPrefix("__MACOSX/") }
            .sorted { $0.uncompressedSize > $1.uncompressedSize }
        for entry in candidates.prefix(8) {
            var head: [UInt8] = []
            var read: UInt64 = 0
            var found = false
            try archive.read(entry, limit: .max) { chunk in
                read += UInt64(chunk.count)
                // Keep a little of the last chunk so a match across the boundary is not missed.
                head = Array(head.suffix(16)) + chunk
                found = Self.contains(head, "<HealthData ") || Self.contains(head, "<HealthData>")
                return !found && read < sniffBytes
            }
            if found { return entry }
        }
        throw HealthExportError.notAHealthExport
    }

    private static func contains(_ bytes: [UInt8], _ text: String) -> Bool {
        let needle = Array(text.utf8)
        guard bytes.count >= needle.count else { return false }
        return bytes.indices.dropLast(needle.count - 1).contains { start in
            bytes[start] == needle[0] && bytes[start..<start + needle.count].elementsEqual(needle)
        }
    }
}
