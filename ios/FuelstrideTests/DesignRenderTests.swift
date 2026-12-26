import CoreGraphics
import FuelstrideDesign
import SwiftUI
import Testing
import UIKit
@testable import Fuelstride

/// Every component sample in the gallery, used for rendered images and review.
enum DesignSample: String, CaseIterable, Sendable {
    case screen
    case glassSurface
    case surface
    case text
    case icon
    case divider
    case skeleton
    case button
    case iconButton
    case fab
    case actionCluster
    case chip
    case textField
    case toggleSwitch
    case slider
    case segmentedControl
    case picker
    case datePicker
    case stepper
    case card
    case listGroup
    case listRow
    case sheet
    case banner
    case toast
    case emptyState
    case errorState
    case metricTile
    case ring
    case trendChart
    case trendChartEmpty
    case zoneBar
    case zoneBarEmpty
    case macroBar
    case weekStrip
    case energyField
    case heroNumber
    case statement
    case arcGauge
    case scallopBadge
    case rollingNumber
    case heroCard
    case energyTile
    case signedTile
    case avatarButton
    case loadSkyline
    case plateRing
    case recipeCover
    case receiptList
    case receiptRow
    case tillTotal
    case fieldHero
    case receiptSkeleton
    case ticket
    case bubble
    case tabGlyph
    case scallopControls

    @MainActor @ViewBuilder
    var view: some View {
        switch self {
        case .screen: ScreenSample()
        case .glassSurface: GlassSurfaceSample()
        case .surface: SurfaceSample()
        case .text: TextSample()
        case .icon: IconSample()
        case .divider: DividerSample()
        case .skeleton: SkeletonSample()
        case .button: ButtonSample()
        case .iconButton: IconButtonSample()
        case .fab: FabSample()
        case .actionCluster: ActionClusterSample()
        case .chip: ChipSample()
        case .textField: TextFieldSample()
        case .toggleSwitch: SwitchSample()
        case .slider: SliderSample()
        case .segmentedControl: SegmentedControlSample()
        case .picker: PickerSample()
        case .datePicker: DatePickerSample()
        case .stepper: StepperSample()
        case .card: CardSample()
        case .listGroup: ListGroupSample()
        case .listRow: ListRowSample()
        case .sheet: SheetSample()
        case .banner: BannerSample()
        case .toast: ToastSample()
        case .emptyState: EmptyStateSample()
        case .errorState: ErrorStateSample()
        case .metricTile: MetricTileSample()
        case .ring: RingSample()
        case .trendChart: TrendChartSample()
        case .trendChartEmpty: TrendChartEmptySample()
        case .zoneBar: ZoneBarSample()
        case .zoneBarEmpty: ZoneBarEmptySample()
        case .macroBar: MacroBarSample()
        case .weekStrip: WeekStripSample()
        case .energyField: EnergyFieldSample()
        case .heroNumber: HeroNumberSample()
        case .statement: StatementSample()
        case .arcGauge: ArcGaugeSample()
        case .scallopBadge: ScallopBadgeSample()
        case .rollingNumber: RollingNumberSample()
        case .heroCard: HeroCardSample()
        case .energyTile: EnergyTileSample()
        case .signedTile: SignedTileSample()
        case .avatarButton: AvatarButtonSample()
        case .loadSkyline: LoadSkylineSample()
        case .plateRing: PlateRingSample()
        case .recipeCover: RecipeCoverSample()
        case .receiptList: ReceiptListSample()
        case .receiptRow: ReceiptRowSample()
        case .tillTotal: TillTotalSample()
        case .fieldHero: FieldHeroSample()
        case .receiptSkeleton: ReceiptSkeleton("Loading receipt", rows: 3)
        case .ticket: TicketSample()
        case .bubble: BubbleSample()
        case .tabGlyph: TabGlyphSample()
        case .scallopControls: ScallopControlsSample()
        }
    }
}

struct DesignRenderCase: Sendable, CustomStringConvertible {
    let sample: DesignSample
    let mode: PreviewMode

    var description: String {
        "\(sample.rawValue)-\(mode.rawValue)"
    }
}

let designRenderCases: [DesignRenderCase] = DesignSample.allCases.flatMap { sample in
    PreviewMode.allCases.map { DesignRenderCase(sample: sample, mode: $0) }
}

@MainActor
@Suite struct DesignRenderTests {
    @Test(arguments: designRenderCases)
    func rendersEveryGallerySample(renderCase: DesignRenderCase) throws {
        let image = try #require(render(renderCase.sample.view, mode: renderCase.mode))
        #expect(image.size.width == 390)
        #expect(image.size.height >= 844)
        #expect(
            hasVisibleContent(image),
            "Expected \(renderCase.description) to render visible content"
        )
        try write(image, name: "gallery-\(renderCase.description)")
    }

    @Test func rendersEveryRegisteredScreenInEveryMode() throws {
        TodayScreens.register()
        ReviewScreens.register()
        FuelScreenCatalog.register()
        HealthImportScreens.register()
        for entry in ScreenGallery.entries {
            for mode in PreviewMode.allCases {
                let name = "screen-\(entry.name)-\(mode.rawValue)"
                let image = try #require(render(
                    entry.makeView(),
                    mode: mode,
                    phoneSized: !entry.isFullHeight,
                    edgeToEdge: true,
                    // A whole column at 2x can be too tall to encode as a PNG.
                    scale: entry.isFullHeight ? 1 : 2
                ))
                #expect(image.size.width == 390)
                #expect(image.size.height >= 844)
                #expect(hasVisibleContent(image), "Expected \(name) to render visible content")
                try write(image, name: name)
            }
        }
    }

    /// Renders a view to a PNG with time frozen at iPhone width, in the chosen mode.
    @MainActor
    func render<Content: View>(
        _ view: Content,
        mode: PreviewMode,
        phoneSized: Bool = false,
        edgeToEdge: Bool = false,
        scale: CGFloat = 2,
        height: CGFloat = 844
    ) -> UIImage? {
        let content = view
            .padding(phoneSized || edgeToEdge ? 0 : GeneratedTokens.Spacing.screenGutter)
            .frame(width: 390, alignment: .topLeading)
            .frame(minHeight: height, maxHeight: phoneSized ? height : nil, alignment: .topLeading)
            .background(mode.scheme.color(.surface))
            .foregroundStyle(mode.scheme.color(.onSurface))
            .fuelstrideScheme(mode.scheme)
            .dynamicTypeSize(mode.dynamicTypeSize)
            .designFrozen()
        let renderer = ImageRenderer(content: content)
        renderer.scale = scale
        renderer.proposedSize = ProposedViewSize(width: 390, height: phoneSized ? height : nil)
        return renderer.uiImage
    }

    private func outputDirectory() throws -> URL {
        let directory: URL
        if let override = ProcessInfo.processInfo.environment["IOS_SCREENS_DIR"], !override.isEmpty {
            directory = URL(fileURLWithPath: override, isDirectory: true)
        } else {
            let source = URL(fileURLWithPath: #filePath)
            directory = source
                .deletingLastPathComponent()
                .appendingPathComponent("../build/ios-screens")
                .standardizedFileURL
        }
        try FileManager.default.createDirectory(at: directory, withIntermediateDirectories: true)
        return directory
    }

    func write(_ image: UIImage, name: String) throws {
        let directory = try outputDirectory()
        let data = try #require(image.pngData())
        try data.write(to: directory.appendingPathComponent("\(name).png"), options: .atomic)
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
