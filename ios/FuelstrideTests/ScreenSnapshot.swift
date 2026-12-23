import CoreGraphics
import SwiftUI
import Testing
import UIKit
@testable import Fuelstride

/// Renders a whole screen, scroll views and system controls included, by hosting it in a window.
/// The design gallery's `ImageRenderer` cannot draw those. The PNG goes into the `ios-screens`
/// folder the workflow uploads.
@MainActor
enum ScreenSnapshot {
    static let width: CGFloat = 390

    @discardableResult
    static func write<Content: View>(
        _ view: Content,
        name: String,
        mode: PreviewMode,
        tallHeight: CGFloat? = nil
    ) async throws -> UIImage {
        // Largest text is taller than a phone, so the whole page can be reviewed in one image.
        let height: CGFloat = tallHeight ?? (mode == .largestText ? 1800 : 844)
        let frame = CGRect(x: 0, y: 0, width: width, height: height)
        let controller = UIHostingController(rootView: view.designFrozen())
        let scene = UIApplication.shared.connectedScenes.compactMap { $0 as? UIWindowScene }.first
        let window = scene.map { UIWindow(windowScene: $0) } ?? UIWindow(frame: frame)
        window.frame = frame
        window.overrideUserInterfaceStyle = mode.scheme.isDark ? .dark : .light
        window.rootViewController = controller
        window.makeKeyAndVisible()
        defer { window.isHidden = true }
        controller.view.frame = window.bounds
        controller.view.layoutIfNeeded()
        // Let tasks, scroll positions and on-appear changes settle.
        try await Task.sleep(for: .milliseconds(500))
        controller.view.layoutIfNeeded()

        let format = UIGraphicsImageRendererFormat()
        // A very tall window at double scale comes back black.
        format.scale = tallHeight == nil ? 2 : 1
        format.opaque = true
        let renderer = UIGraphicsImageRenderer(bounds: window.bounds, format: format)
        var image = renderer.image { _ in
            _ = window.drawHierarchy(in: window.bounds, afterScreenUpdates: true)
        }
        // A window much taller than the screen can come back flat; its layers still draw.
        if tallHeight != nil, !hasVisibleContent(image) {
            image = renderer.image { context in
                window.layer.render(in: context.cgContext)
            }
        }
        let data = try #require(image.pngData())
        try data.write(to: try directory().appendingPathComponent("screen-\(name)-\(mode.rawValue).png"))
        return image
    }

    private static func directory() throws -> URL {
        let directory: URL
        if let override = ProcessInfo.processInfo.environment["IOS_SCREENS_DIR"], !override.isEmpty {
            directory = URL(fileURLWithPath: override, isDirectory: true)
        } else {
            directory = URL(fileURLWithPath: #filePath)
                .deletingLastPathComponent()
                .appendingPathComponent("../build/ios-screens")
                .standardizedFileURL
        }
        try FileManager.default.createDirectory(at: directory, withIntermediateDirectories: true)
        return directory
    }

    /// Whether the image is more than a flat colour.
    static func hasVisibleContent(_ image: UIImage) -> Bool {
        guard let cgImage = image.cgImage,
              let data = cgImage.dataProvider?.data,
              let bytes = CFDataGetBytePtr(data)
        else {
            return false
        }
        let bytesPerPixel = cgImage.bitsPerPixel / 8
        var colours = Set<Int>()
        for row in stride(from: 0, to: cgImage.height, by: 8) {
            for column in stride(from: 0, to: cgImage.width, by: 8) {
                let offset = row * cgImage.bytesPerRow + column * bytesPerPixel
                colours.insert(Int(bytes[offset]) << 16 | Int(bytes[offset + 1]) << 8 | Int(bytes[offset + 2]))
            }
        }
        return colours.count > 4
    }
}
