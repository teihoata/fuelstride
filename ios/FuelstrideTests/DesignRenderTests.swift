import CoreGraphics
import FuelstrideDesign
import SwiftUI
import Testing
import UIKit
@testable import Fuelstride

/// Every component sample in the gallery, used for rendered tests.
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
    case zoneBar
    case macroBar
    case weekStrip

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
        case .zoneBar: ZoneBarSample()
        case .macroBar: MacroBarSample()
        case .weekStrip: WeekStripSample()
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
    func rendersEveryComponentInLightDarkAndLargestText(renderCase: DesignRenderCase) {
        let image = render(renderCase.sample, mode: renderCase.mode)
        #expect(image.size == CGSize(width: 390, height: 1200))
        #expect(
            hasVisibleContent(image),
            "Expected \(renderCase.description) to render visible content"
        )
    }

    private func render(_ sample: DesignSample, mode: PreviewMode) -> UIImage {
        let content = AnyView(
            sample.view
                .frame(maxWidth: .infinity, maxHeight: .infinity, alignment: .topLeading)
                .background(mode.scheme.color(.surface))
                .foregroundStyle(mode.scheme.color(.onSurface))
                .fuelstrideScheme(mode.scheme)
                .dynamicTypeSize(mode.dynamicTypeSize)
        )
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
