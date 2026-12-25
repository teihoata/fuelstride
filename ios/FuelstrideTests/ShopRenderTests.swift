import FuelstrideDesign
import FuelstrideKit
import SwiftUI
import Testing
import UIKit
@testable import Fuelstride

/// Every Shop screen state, rendered for design review. They are hosted in a window rather than
/// drawn by `ImageRenderer`, which cannot draw navigation bars or scrolling screens.
enum ShopScreenState: String, CaseIterable, Sendable {
    case listContent, listTrolley, listLoading, listEmpty, listError, listOffline
    case listOfflineNotice, listLongNames, listUnpriced
    case pantryContent, pantryLoading, pantryEmpty, pantryError, pantryOffline
    case pricesContent, pricesLoading, pricesEmpty, pricesError, pricesOffline
    case receiptSource, receiptReading, receiptReview, receiptSaved, receiptEmpty, receiptError
    case receiptUnavailable

    var isContent: Bool {
        [
            .listContent, .listTrolley, .listLongNames, .listUnpriced, .pantryContent,
            .pricesContent, .receiptReview
        ].contains(self)
    }
}

struct ShopRenderCase: Sendable, CustomStringConvertible {
    let state: ShopScreenState
    let mode: PreviewMode
    /// Tall enough to show the whole receipt, not only the first screen.
    let isFull: Bool

    var description: String {
        "shop-\(state.rawValue)-\(mode.rawValue)\(isFull ? "-full" : "")"
    }

    var height: CGFloat {
        guard isFull else { return 844 }
        return mode == .largestText ? 3200 : 1500
    }
}

let shopRenderCases: [ShopRenderCase] = ShopScreenState.allCases.flatMap { state in
    PreviewMode.allCases.flatMap { mode in
        (state.isContent ? [false, true] : [false]).map {
            ShopRenderCase(state: state, mode: mode, isFull: $0)
        }
    }
}

/// Where the Shop images go for design review.
func shopScreensDirectory() throws -> URL {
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

@MainActor
@Suite(.serialized) struct ShopRenderTests {
    @Test(arguments: shopRenderCases)
    func rendersEveryShopState(renderCase: ShopRenderCase) async throws {
        let size = CGSize(width: 390, height: renderCase.height)
        let root = screen(renderCase.state)
            .energy(.fuel)
            .fuelstrideScheme(renderCase.mode.scheme)
            .dynamicTypeSize(renderCase.mode.dynamicTypeSize)
            .designFrozen()
        // A window with no scene draws nothing, so it joins the test host's.
        let scene = try #require(UIApplication.shared.connectedScenes.compactMap { $0 as? UIWindowScene }.first)
        let window = UIWindow(windowScene: scene)
        window.frame = CGRect(origin: .zero, size: size)
        window.overrideUserInterfaceStyle = renderCase.mode.scheme.isDark ? .dark : .light
        window.rootViewController = UIHostingController(rootView: root)
        window.makeKeyAndVisible()
        window.layoutIfNeeded()
        // Gives the navigation bar and lazy layout a turn of the run loop to settle.
        try await Task.sleep(for: .milliseconds(150))
        let format = UIGraphicsImageRendererFormat()
        format.scale = 2
        let image = UIGraphicsImageRenderer(bounds: window.bounds, format: format).image { context in
            if !window.drawHierarchy(in: window.bounds, afterScreenUpdates: true) {
                window.layer.render(in: context.cgContext)
            }
        }
        window.isHidden = true
        let data = try #require(image.pngData())
        #expect(showsSomething(image), "Expected \(renderCase.description) to show something")
        try data.write(to: shopScreensDirectory().appendingPathComponent("\(renderCase.description).png"))
    }

    /// Whether the image holds more than a handful of colours, so a blank render fails.
    private func showsSomething(_ image: UIImage) -> Bool {
        guard let cgImage = image.cgImage,
              let data = cgImage.dataProvider?.data,
              let bytes = CFDataGetBytePtr(data)
        else {
            return false
        }
        let bytesPerPixel = cgImage.bitsPerPixel / 8
        var colours: Set<[UInt8]> = []
        for row in stride(from: 0, to: cgImage.height, by: 8) {
            for column in stride(from: 0, to: cgImage.width, by: 8) {
                let offset = row * cgImage.bytesPerRow + column * bytesPerPixel
                colours.insert((0..<bytesPerPixel).map { bytes[offset + $0] })
                if colours.count > 4 {
                    return true
                }
            }
        }
        return false
    }

    private func screen(_ state: ShopScreenState) -> AnyView {
        switch state {
        case .listContent, .listTrolley, .listLoading, .listEmpty, .listError, .listOffline,
             .listOfflineNotice, .listLongNames, .listUnpriced:
            AnyView(NavigationStack { ShopListScreen(model: listModel(state)) })
        case .pantryContent, .pantryLoading, .pantryEmpty, .pantryError, .pantryOffline:
            AnyView(NavigationStack {
                ShopPantryScreen(model: ShopPreviewSupport.pantryModel(state: pantryState(state)), autoLoad: false)
            })
        case .pricesContent, .pricesLoading, .pricesEmpty, .pricesError, .pricesOffline:
            AnyView(NavigationStack {
                ShopPriceBookScreen(model: ShopPreviewSupport.priceBookModel(state: priceState(state)))
            })
        case .receiptSource, .receiptReading, .receiptReview, .receiptSaved, .receiptEmpty, .receiptError,
             .receiptUnavailable:
            AnyView(ShopReceiptScreen(model: ShopPreviewSupport.receiptModel(state: receiptState(state))) {})
        }
    }

    private func listModel(_ state: ShopScreenState) -> ShopListViewModel {
        switch state {
        case .listLoading:
            ShopPreviewSupport.listModel(state: .loading, estimateState: .loading)
        case .listEmpty:
            ShopPreviewSupport.listModel(state: .empty)
        case .listError:
            ShopPreviewSupport.listModel(state: .error(.server("Refresh in a moment to try again.")))
        case .listOffline, .listOfflineNotice:
            ShopPreviewSupport.listModel(
                state: .content(ShopRenderData.list(ticked: ["eggs"]), isStale: true),
                estimateState: .content(ShopRenderData.estimate, isStale: true),
                pending: ["eggs": true],
                notice: state == .listOfflineNotice
                    ? ShopNotice(kind: .error, title: "Couldn't add to pantry", message: "Try again in a moment.")
                    : nil
            )
        case .listLongNames:
            ShopPreviewSupport.listModel(
                state: .content(ShopRenderData.longNames, isStale: false),
                estimateState: .content(ShopRenderData.estimate, isStale: false)
            )
        case .listUnpriced:
            ShopPreviewSupport.listModel(
                state: .content(ShopRenderData.unpricedList, isStale: false),
                estimateState: .content(ShopRenderData.unpricedEstimate, isStale: false)
            )
        default:
            ShopPreviewSupport.listModel(
                state: .content(
                    ShopRenderData.list(ticked: state == .listTrolley ? ["yoghurt", "eggs", "oats"] : []),
                    isStale: false
                ),
                estimateState: .content(ShopRenderData.estimate, isStale: false)
            )
        }
    }

    private func pantryState(_ state: ShopScreenState) -> ShopLoadState<[ShopPantryItem]> {
        switch state {
        case .pantryLoading: .loading
        case .pantryEmpty: .empty
        case .pantryError: .error(.offline)
        case .pantryOffline: .content(ShopPreviewData.pantryItems, isStale: true)
        default: .content(ShopPreviewData.pantryItems, isStale: false)
        }
    }

    private func priceState(_ state: ShopScreenState) -> ShopLoadState<[ShopSavedPrice]> {
        switch state {
        case .pricesLoading: .loading
        case .pricesEmpty: .empty
        case .pricesError: .error(.offline)
        case .pricesOffline: .content([ShopPreviewData.savedPrice], isStale: true)
        default: .content([ShopPreviewData.savedPrice], isStale: false)
        }
    }

    private func receiptState(_ state: ShopScreenState) -> ShopReceiptViewModel.State {
        switch state {
        case .receiptReading: .processing
        case .receiptReview: .review(ShopPreviewData.receiptLines)
        case .receiptSaved: .saved(count: 2)
        case .receiptEmpty: .empty
        case .receiptError: .error(.offline)
        case .receiptUnavailable: .error(.unavailable)
        default: .idle
        }
    }
}

/// An invented week's shop, long enough to show the receipt as people will see it.
private enum ShopRenderData {
    private struct Row {
        let id: String
        let name: String
        let quantity: Double
        let unit: QuantityUnit
        let aisle: Aisle
        let cents: Int
        var basis = PriceEstimateBasis.ownPrice
    }

    private static let rows: [Row] = [
        Row(
            id: "kumara",
            name: "Kūmara",
            quantity: 1200,
            unit: .gram,
            aisle: .produce,
            cents: 540
        ),
        Row(
            id: "berries",
            name: "Blueberries",
            quantity: 2,
            unit: .each,
            aisle: .produce,
            cents: 900,
            basis: .nationalAverage
        ),
        Row(
            id: "spinach",
            name: "Spinach",
            quantity: 1,
            unit: .each,
            aisle: .produce,
            cents: 390
        ),
        Row(
            id: "chicken",
            name: "Chicken thighs",
            quantity: 900,
            unit: .gram,
            aisle: .meatSeafood,
            cents: 1450
        ),
        Row(
            id: "salmon",
            name: "Salmon fillets",
            quantity: 400,
            unit: .gram,
            aisle: .meatSeafood,
            cents: 1980
        ),
        Row(
            id: "yoghurt",
            name: "Greek yoghurt",
            quantity: 1000,
            unit: .gram,
            aisle: .dairyEggs,
            cents: 750
        ),
        Row(
            id: "eggs",
            name: "Eggs",
            quantity: 12,
            unit: .each,
            aisle: .dairyEggs,
            cents: 990,
            basis: .nationalAverage
        ),
        Row(
            id: "oats",
            name: "Rolled oats",
            quantity: 1500,
            unit: .gram,
            aisle: .pantry,
            cents: 620
        ),
        Row(
            id: "soba",
            name: "Soba noodles",
            quantity: 2,
            unit: .each,
            aisle: .pantry,
            cents: 760
        )
    ]

    static func list(ticked: Set<String>) -> ShopListData {
        ShopListData(
            id: ShopPreviewData.listID,
            title: "Week of 21/12/2026",
            retailer: .paknsave,
            items: rows.map { row in
                ShopItem(
                    id: row.id,
                    name: row.name,
                    quantity: row.quantity,
                    unit: row.unit,
                    aisle: row.aisle,
                    estimate: ShopPriceEstimate(cents: row.cents, basis: row.basis, observedAt: nil, retailer: nil),
                    checked: ticked.contains(row.id)
                )
            }
        )
    }

    static var longNames: ShopListData {
        var list = list(ticked: ["yoghurt"])
        let names = [
            "kumara": "Orange kūmara, washed, from Northland",
            "chicken": "Free range boneless skinless chicken thighs",
            "yoghurt": "Unsweetened thick Greek style natural yoghurt"
        ]
        list.items = list.items.map { item in
            guard let name = names[item.id] else { return item }
            return ShopItem(
                id: item.id,
                name: name,
                quantity: item.quantity,
                unit: item.unit,
                aisle: item.aisle,
                estimate: item.estimate,
                checked: item.checked
            )
        }
        return list
    }

    static let estimate = ShopEstimateData(
        listId: ShopPreviewData.listID,
        totalCents: rows.reduce(0) { $0 + $1.cents },
        items: rows.map { row in
            ShopEstimateItem(
                itemId: row.id,
                estimate: ShopPriceEstimate(
                    cents: row.cents,
                    basis: row.basis,
                    observedAt: "2026-12-12T10:30:00Z",
                    retailer: .paknsave
                )
            )
        }
    )

    /// A week's shop with no prices at all, so the hero must show words rather than $0.00.
    static let unpricedList: ShopListData = {
        var list = list(ticked: [])
        list.items = rows.map { row in
            ShopItem(
                id: row.id,
                name: row.name,
                quantity: row.quantity,
                unit: row.unit,
                aisle: row.aisle,
                estimate: ShopPriceEstimate(cents: 0, basis: .none, observedAt: nil, retailer: nil),
                checked: false
            )
        }
        return list
    }()

    static let unpricedEstimate = ShopEstimateData(
        listId: ShopPreviewData.listID,
        totalCents: 0,
        items: rows.map { row in
            ShopEstimateItem(
                itemId: row.id,
                estimate: ShopPriceEstimate(cents: 0, basis: .none, observedAt: nil, retailer: nil)
            )
        }
    )
}
