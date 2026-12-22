import FuelstrideDesign
import SwiftUI
import Testing
import UIKit
@testable import Fuelstride

/// Where a wrapped receipt row puts its price, checked on the pixels it draws.
@MainActor
@Suite struct ShopReceiptRowTests {
    @Test func aWrappedRowKeepsItsPriceOnTheFirstLine() throws {
        let priced = try row(price: "9.90")
        let repriced = try row(price: "8.80")
        // Only the price differs between the two, so the pixels that differ are where it is.
        let price = try #require(priced.bounds { priced[$0] != repriced[$0] })
        #expect(Int(price.maxY) < priced.height / 2, "The price left the first line")
        #expect(Int(price.maxX) > priced.width - 80, "The price left the trailing edge")

        let unpriced = try row(price: "")
        let paper = unpriced[0]
        let ink = try #require(unpriced.bounds { unpriced[$0] != paper })
        #expect(ink.maxX > price.minX, "Room is still held for a price that is not there")
    }

    /// A row with a long name at the largest text size, on paper.
    private func row(price: String) throws -> Pixels {
        let mode = PreviewMode.largestText
        let line = ReceiptLine(
            id: "tomatoes",
            name: "Red and ripe vine tomatoes in a big bag of ten",
            quantity: "1 kg",
            price: price
        )
        let renderer = ImageRenderer(
            content: ReceiptRow(line: line)
                .padding(GeneratedTokens.Spacing.lg)
                .frame(width: 300)
                .background(mode.scheme.paperSurface)
                .fuelstrideScheme(mode.scheme)
                .dynamicTypeSize(mode.dynamicTypeSize)
        )
        renderer.scale = 2
        let image = try #require(renderer.uiImage)
        let name = price.isEmpty ? "unpriced" : price
        try #require(image.pngData())
            .write(to: shopScreensDirectory().appendingPathComponent("shop-wrappedRow-\(name).png"))
        return try #require(Pixels(image))
    }
}

/// An image's pixels, to ask where on it something was drawn. A pixel is found by its index,
/// counting along each row from the top leading corner.
private struct Pixels {
    let width: Int
    let height: Int
    private let values: [UInt32]

    init?(_ image: UIImage) {
        guard let source = image.cgImage else { return nil }
        let width = source.width
        let height = source.height
        var values = [UInt32](repeating: 0, count: width * height)
        let drawn = values.withUnsafeMutableBytes { buffer -> Bool in
            guard let context = CGContext(
                data: buffer.baseAddress,
                width: width,
                height: height,
                bitsPerComponent: 8,
                bytesPerRow: width * 4,
                space: CGColorSpaceCreateDeviceRGB(),
                bitmapInfo: CGImageAlphaInfo.premultipliedLast.rawValue
            ) else {
                return false
            }
            context.draw(source, in: CGRect(x: 0, y: 0, width: width, height: height))
            return true
        }
        guard drawn else { return nil }
        self.width = width
        self.height = height
        self.values = values
    }

    subscript(index: Int) -> UInt32 {
        values[index]
    }

    /// The smallest rectangle holding every pixel that matches.
    func bounds(where matches: (Int) -> Bool) -> CGRect? {
        values.indices.filter(matches).reduce(nil) { found, index in
            let pixel = CGRect(x: index % width, y: index / width, width: 1, height: 1)
            return found?.union(pixel) ?? pixel
        }
    }
}
