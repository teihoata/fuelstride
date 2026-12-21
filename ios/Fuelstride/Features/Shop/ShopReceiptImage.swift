import Foundation
import FuelstrideKit
import UIKit

/// Checks and prepares a receipt photo for upload.
enum ShopReceiptImage {
    /// The largest image the receipts route accepts, in bytes.
    static let maxBytes = 8 * 1024 * 1024

    static func mediaType(for data: Data) -> ReceiptMediaType? {
        let bytes = [UInt8](data.prefix(12))
        if bytes.count >= 8,
           bytes[0] == 0x89, bytes[1] == 0x50, bytes[2] == 0x4E, bytes[3] == 0x47 {
            return .png
        }
        if bytes.count >= 3, bytes[0] == 0xFF, bytes[1] == 0xD8, bytes[2] == 0xFF {
            return .jpeg
        }
        if bytes.count >= 12,
           bytes[0] == 0x52, bytes[1] == 0x49, bytes[2] == 0x46, bytes[3] == 0x46,
           bytes[8] == 0x57, bytes[9] == 0x45, bytes[10] == 0x42, bytes[11] == 0x50 {
            return .webp
        }
        return nil
    }

    /// Converts camera or library data to a format the API accepts, JPEG when
    /// the original is another format such as HEIC. Returns nil for unreadable data.
    static func prepare(_ data: Data) -> (data: Data, mediaType: ReceiptMediaType)? {
        guard !data.isEmpty else { return nil }
        if let mediaType = mediaType(for: data) {
            return (data, mediaType)
        }
        guard let image = UIImage(data: data),
              let jpeg = image.jpegData(compressionQuality: 0.85)
        else {
            return nil
        }
        return (jpeg, .jpeg)
    }
}
