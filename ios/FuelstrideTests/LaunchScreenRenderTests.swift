import Testing
import UIKit

/// Draws the launch screen storyboard to PNGs for the design review.
@MainActor
@Suite struct LaunchScreenRenderTests {
    @Test(arguments: [UIUserInterfaceStyle.light, .dark])
    func rendersTheLaunchScreen(style: UIUserInterfaceStyle) throws {
        let storyboard = UIStoryboard(name: "LaunchScreen", bundle: .main)
        let controller = try #require(storyboard.instantiateInitialViewController())
        controller.overrideUserInterfaceStyle = style
        let size = CGSize(width: 390, height: 844)
        controller.view.frame = CGRect(origin: .zero, size: size)
        controller.view.layoutIfNeeded()
        let image = UIGraphicsImageRenderer(size: size).image { context in
            controller.view.layer.render(in: context.cgContext)
        }
        let directory = URL(fileURLWithPath: #filePath)
            .deletingLastPathComponent()
            .appendingPathComponent("../build/ios-screens")
            .standardizedFileURL
        try FileManager.default.createDirectory(at: directory, withIntermediateDirectories: true)
        let name = style == .dark ? "launch-dark" : "launch-light"
        let data = try #require(image.pngData())
        try data.write(to: directory.appendingPathComponent("\(name).png"), options: .atomic)
    }
}
