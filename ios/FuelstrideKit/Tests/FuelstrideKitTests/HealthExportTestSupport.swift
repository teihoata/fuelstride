import CZlib
// Invented records read best a line or two each.
// swiftlint:disable multiline_arguments
import Foundation
@testable import FuelstrideKit

/// Invented exports for the tests. Nothing here is anyone's data.
enum ExportFixture {
    static let watch = "Test Watch"
    static let phone = "Test Phone"

    /// A DOCTYPE with what real ones carry: comments with `>` and quotes, and a repeated attribute.
    static let doctype = """
    <!DOCTYPE HealthData [
    <!-- HealthKit Export Version: 14 --> <!-- it's "quoted" > here ] -->
    <!ELEMENT HealthData (ExportDate,Me,(Record|Workout)*)>
    <!ATTLIST Record
      startDate CDATA #REQUIRED
      startDate CDATA #REQUIRED
      unit CDATA "a>b]"
    >
    ]>
    """

    static func document(_ body: String) -> String {
        """
        <?xml version="1.0" encoding="UTF-8"?>
        \(doctype)
        <HealthData locale="en_NZ">
         <ExportDate value="2026-12-20 09:00:00 +1300"/>
         <Me HKCharacteristicTypeIdentifierDateOfBirth="1990-01-01"/>
        \(body)
        </HealthData>
        """
    }

    static func record(
        _ type: String,
        value: String,
        unit: String? = nil,
        start: String,
        end: String? = nil,
        source: String = watch
    ) -> String {
        let identifier = type == "SleepAnalysis"
            ? "HKCategoryTypeIdentifierSleepAnalysis"
            : "HKQuantityTypeIdentifier\(type)"
        let unitText = unit.map { " unit=\"\($0)\"" } ?? ""
        return """
         <Record type="\(identifier)" sourceName="\(source)"\(unitText) value="\(value)" \
        startDate="\(start)" endDate="\(end ?? start)"/>
        """
    }

    static func zip(_ entries: [(String, String)], deflate: Bool = true) throws -> URL {
        var file: [UInt8] = []
        var directory: [UInt8] = []
        for (name, text) in entries {
            let plain = Array(text.utf8)
            let stored = deflate ? deflated(plain) : plain
            let offset = UInt32(file.count)
            let nameBytes = Array(name.utf8)
            func common(into out: inout [UInt8]) {
                append(&out, UInt16(20))
                append(&out, UInt16(0))
                append(&out, UInt16(deflate ? 8 : 0))
                append(&out, UInt32(0))
                append(&out, UInt32(0))
                append(&out, UInt32(stored.count))
                append(&out, UInt32(plain.count))
                append(&out, UInt16(nameBytes.count))
                append(&out, UInt16(0))
            }
            append(&file, UInt32(0x0403_4b50))
            common(into: &file)
            file += nameBytes
            file += stored
            append(&directory, UInt32(0x0201_4b50))
            append(&directory, UInt16(20))
            common(into: &directory)
            directory += [UInt8](repeating: 0, count: 10)
            append(&directory, offset)
            directory += nameBytes
        }
        let directoryOffset = UInt32(file.count)
        file += directory
        append(&file, UInt32(0x0605_4b50))
        append(&file, UInt32(0))
        append(&file, UInt16(entries.count))
        append(&file, UInt16(entries.count))
        append(&file, UInt32(directory.count))
        append(&file, directoryOffset)
        append(&file, UInt16(0))
        return try write(Data(file))
    }

    static func export(_ body: String) throws -> URL {
        try zip([("apple_health_export/export.xml", document(body))])
    }

    static func write(_ data: Data) throws -> URL {
        let url = FileManager.default.temporaryDirectory
            .appendingPathComponent("export-test-\(UUID().uuidString).zip")
        try data.write(to: url)
        return url
    }

    private static func append<T: FixedWidthInteger>(_ out: inout [UInt8], _ value: T) {
        withUnsafeBytes(of: value.littleEndian) { out += $0 }
    }

    private static func deflated(_ input: [UInt8]) -> [UInt8] {
        var stream = z_stream()
        deflateInit2_(
            &stream, Z_DEFAULT_COMPRESSION, Z_DEFLATED, -MAX_WBITS, 8, Z_DEFAULT_STRATEGY,
            ZLIB_VERSION, Int32(MemoryLayout<z_stream>.size)
        )
        defer { deflateEnd(&stream) }
        var output = [UInt8](repeating: 0, count: Int(deflateBound(&stream, uLong(input.count))) + 16)
        var source = input
        let written = source.withUnsafeMutableBufferPointer { from in
            output.withUnsafeMutableBufferPointer { into in
                stream.next_in = from.baseAddress
                stream.avail_in = uInt(from.count)
                stream.next_out = into.baseAddress
                stream.avail_out = uInt(into.count)
                _ = deflate(&stream, Z_FINISH)
                return into.count - Int(stream.avail_out)
            }
        }
        return Array(output[0..<written])
    }
}
// swiftlint:enable multiline_arguments
