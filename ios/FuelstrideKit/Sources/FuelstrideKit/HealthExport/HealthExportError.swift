import Foundation

/// Why a chosen file could not be read as an Apple Health export.
public enum HealthExportError: Error, Equatable, Sendable {
    /// The file is not a zip.
    case notAZip
    /// A zip with no Health export inside it.
    case notAHealthExport
    /// The zip is cut short or damaged.
    case damaged
    /// The unzipped data is larger than the limit.
    case tooLarge
    /// The zip is password protected or uses a method other than deflate.
    case unsupportedZip
    /// The file could not be read from disk.
    case unreadable

    public var message: String {
        switch self {
        case .notAZip, .notAHealthExport:
            "That isn't an Apple Health export. In the Health app, tap your picture, then Export All "
                + "Health Data, and choose the export.zip it saves."
        case .damaged:
            "That zip is damaged or incomplete. Make the export again in the Health app and choose the new file."
        case .tooLarge:
            "That export is too large to read on this phone."
        case .unsupportedZip:
            "That zip is password protected or packed in a way Fuelstride can't open. "
                + "Choose the export.zip as the Health app saved it."
        case .unreadable:
            "Couldn't read that file. Choose it again."
        }
    }
}
