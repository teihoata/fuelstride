import FuelstrideDesign
import SwiftUI
import UIKit

/// One of the generated custom tab glyphs, drawn on a 24 grid with 2-point rounded strokes in its
/// outline form, or filled when selected.
struct TabGlyph: View {
    private let glyph: GeneratedTokens.Glyph
    private let isFilled: Bool
    private let size: CGFloat

    init(glyph: GeneratedTokens.Glyph, isFilled: Bool = false, size: CGFloat = 24) {
        self.glyph = glyph
        self.isFilled = isFilled
        self.size = size
    }

    var body: some View {
        Group {
            if isFilled {
                scaledPath(filled: true).fill()
            } else {
                scaledPath(filled: false)
                    .stroke(style: StrokeStyle(lineWidth: 2 * size / 24, lineCap: .round, lineJoin: .round))
            }
        }
        .frame(width: size, height: size)
        .accessibilityElement(children: .ignore)
        .accessibilityLabel(glyph.label)
    }

    private func scaledPath(filled: Bool) -> Path {
        let source = filled ? glyph.filledPath : glyph.outlinePath
        let factor = size / 24
        return source.applying(CGAffineTransform(scaleX: factor, y: factor))
    }

    /// A template image of the glyph for the system tab bar, filled when selected.
    @MainActor
    static func image(glyph: GeneratedTokens.Glyph, isFilled: Bool, size: CGFloat = 25) -> UIImage {
        let format = UIGraphicsImageRendererFormat()
        format.scale = 3
        format.opaque = false
        let renderer = UIGraphicsImageRenderer(size: CGSize(width: size, height: size), format: format)
        let image = renderer.image { _ in
            let source = isFilled ? glyph.filledPath : glyph.outlinePath
            let factor = size / 24
            let path = UIBezierPath(cgPath: source.applying(
                CGAffineTransform(scaleX: factor, y: factor)
            ).cgPath)
            UIColor.black.setFill()
            UIColor.black.setStroke()
            if isFilled {
                path.fill()
            } else {
                path.lineWidth = 2 * factor
                path.lineCapStyle = .round
                path.lineJoinStyle = .round
                path.stroke()
            }
        }
        return image.withRenderingMode(.alwaysTemplate)
    }
}
