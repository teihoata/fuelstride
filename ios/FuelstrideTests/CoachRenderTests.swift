import CoreGraphics
import FuelstrideDesign
import SwiftUI
import Testing
import UIKit
@testable import Fuelstride

struct CoachRenderCase: Sendable, CustomStringConvertible {
    let state: CoachPreviewState
    let mode: PreviewMode

    var description: String {
        "\(state.rawValue)-\(mode.rawValue)"
    }
}

let coachRenderCases: [CoachRenderCase] = CoachPreviewState.allCases.flatMap { state in
    PreviewMode.allCases.map { CoachRenderCase(state: state, mode: $0) }
}

@MainActor
@Suite struct CoachRenderTests {
    @Test(arguments: coachRenderCases)
    func rendersEveryCoachStateInLightDarkAndLargestText(renderCase: CoachRenderCase) {
        let image = render(state: renderCase.state, mode: renderCase.mode)
        #expect(image.size == CGSize(width: 390, height: 1200))
        #expect(
            hasVisibleContent(image),
            "Expected \(renderCase.description) to render visible content"
        )
    }

    private func render(state: CoachPreviewState, mode: PreviewMode) -> UIImage {
        let content = CoachPreviewScreen(state: state, mode: mode)
        let controller = UIHostingController(rootView: content)
        let frame = CGRect(x: 0, y: 0, width: 390, height: 1200)
        let window = UIWindow(frame: frame)
        window.rootViewController = controller
        window.makeKeyAndVisible()
        controller.view.frame = window.bounds
        controller.view.setNeedsLayout()
        controller.view.layoutIfNeeded()

        let format = UIGraphicsImageRendererFormat()
        format.scale = 1
        format.opaque = true
        let renderer = UIGraphicsImageRenderer(bounds: controller.view.bounds, format: format)
        let image = renderer.image { _ in
            _ = controller.view.drawHierarchy(in: controller.view.bounds, afterScreenUpdates: true)
        }
        window.isHidden = true
        return image
    }

    private func hasVisibleContent(_ image: UIImage) -> Bool {
        guard let cgImage = image.cgImage,
              let data = cgImage.dataProvider?.data,
              let bytes = CFDataGetBytePtr(data)
        else {
            return false
        }
        let bytesPerPixel = cgImage.bitsPerPixel / 8
        guard bytesPerPixel >= 3 else {
            return false
        }
        var firstRed = -1
        var firstGreen = -1
        var firstBlue = -1
        var distinct = 0
        for rowIndex in stride(from: 0, to: cgImage.height, by: 4) {
            for columnIndex in stride(from: 0, to: cgImage.width, by: 4) {
                let offset = rowIndex * cgImage.bytesPerRow + columnIndex * bytesPerPixel
                let red = Int(bytes[offset])
                let green = Int(bytes[offset + 1])
                let blue = Int(bytes[offset + 2])
                if firstRed < 0 {
                    firstRed = red
                    firstGreen = green
                    firstBlue = blue
                } else if red != firstRed || green != firstGreen || blue != firstBlue {
                    distinct += 1
                }
            }
        }
        return distinct > 4
    }
}
