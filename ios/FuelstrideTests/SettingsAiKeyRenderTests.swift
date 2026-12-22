import CoreGraphics
import FuelstrideDesign
import FuelstrideKit
import SwiftUI
import Testing
import UIKit
@testable import Fuelstride

private struct RenderAiKeyService: AiKeyServicing {
    func getAiSettings() async -> APIResult<AiSettingsResponse> {
        .offline
    }

    func updateAiSettings(_ body: UpdateAiSettingsBody) async -> APIResult<AiSettingsResponse> {
        .offline
    }

    func deleteAiSettings() async -> APIResult<EmptyResponse> {
        .offline
    }
}

enum AiKeyRenderState: String, CaseIterable, Sendable {
    case loading
    case noKey
    case server
    case gemini
    case claude
    case checking
    case saved
    case rejected
    case removing
    case offline
    case error

    @MainActor
    func model() -> AiKeySettingsViewModel {
        switch self {
        case .loading, .noKey, .server:
            return baseModel()
        case .gemini, .claude:
            return personalModel()
        case .checking, .saved, .rejected:
            return noticeModel()
        case .removing, .offline, .error:
            return edgeModel()
        }
    }

    @MainActor
    private func baseModel() -> AiKeySettingsViewModel {
        let service = RenderAiKeyService()
        switch self {
        case .loading:
            return AiKeySettingsViewModel(service: service, initialState: .loading)
        case .noKey:
            return AiKeySettingsViewModel(service: service, initialState: .loaded(.none))
        default:
            return AiKeySettingsViewModel(service: service, initialState: .loaded(.server))
        }
    }

    @MainActor
    private func personalModel() -> AiKeySettingsViewModel {
        let service = RenderAiKeyService()
        switch self {
        case .claude:
            return AiKeySettingsViewModel(
                service: service,
                initialState: .loaded(.personal(provider: .anthropic, keyHint: "9F4K"))
            )
        default:
            return AiKeySettingsViewModel(
                service: service,
                initialState: .loaded(.personal(provider: .gemini, keyHint: "WXYZ"))
            )
        }
    }

    @MainActor
    private func noticeModel() -> AiKeySettingsViewModel {
        let service = RenderAiKeyService()
        switch self {
        case .checking:
            return AiKeySettingsViewModel(
                service: service,
                initialState: .loaded(.none),
                initialKeyDraft: "example-gemini-key-WXYZ",
                initialIsSaving: true
            )
        case .saved:
            return AiKeySettingsViewModel(
                service: service,
                initialState: .loaded(.personal(provider: .gemini, keyHint: "WXYZ")),
                initialNotice: AiKeyNotice(
                    kind: .success,
                    title: AiKeyCopy.successTitle,
                    message: "Using your Gemini key (ends WXYZ)."
                )
            )
        default:
            return AiKeySettingsViewModel(
                service: service,
                initialState: .loaded(.none),
                initialNotice: AiKeyNotice(
                    kind: .error,
                    title: AiKeyCopy.saveErrorTitle,
                    message: "Google Gemini rejected this API key. Check that you copied the whole key "
                        + "and that it is active."
                )
            )
        }
    }

    @MainActor
    private func edgeModel() -> AiKeySettingsViewModel {
        let service = RenderAiKeyService()
        switch self {
        case .removing:
            return AiKeySettingsViewModel(
                service: service,
                initialState: .loaded(.personal(provider: .gemini, keyHint: "WXYZ")),
                initialIsRemoving: true
            )
        case .offline:
            return AiKeySettingsViewModel(service: service, initialState: .error(.offline))
        default:
            return AiKeySettingsViewModel(
                service: service,
                initialState: .error(.api(
                    code: .internalError,
                    message: "The server couldn't load your AI settings. Try again."
                ))
            )
        }
    }
}

struct AiKeyRenderCase: Sendable, CustomStringConvertible {
    let state: AiKeyRenderState
    let mode: PreviewMode

    var description: String {
        "\(state.rawValue)-\(mode.rawValue)"
    }
}

let aiKeyRenderCases: [AiKeyRenderCase] = AiKeyRenderState.allCases.flatMap { state in
    PreviewMode.allCases.map { AiKeyRenderCase(state: state, mode: $0) }
}

@MainActor
@Suite struct AiKeyRenderTests {
    @Test(arguments: aiKeyRenderCases)
    func rendersEveryAIKeyScreenState(renderCase: AiKeyRenderCase) throws {
        let model = renderCase.state.model()
        let image = try render(
            NavigationStack {
                SettingsAiKeyScreen(model: model)
            },
            mode: renderCase.mode
        )
        #expect(image.size.width == 390)
        #expect(image.size.height >= 844)
        #expect(hasVisibleContent(image), "Expected \(renderCase.description) to render visible content")
        try write(image, name: "screen-ai-\(renderCase.description)")
    }

    @Test(arguments: PreviewMode.allCases)
    func rendersTheOnboardingAIKeyStep(mode: PreviewMode) throws {
        let model = AiKeySettingsViewModel(
            service: RenderAiKeyService(),
            initialState: .loaded(.none)
        )
        let view = AIKeyStepView(
            model: model,
            canGoBack: true,
            onBack: {},
            onContinue: {},
            onSkip: {}
        )
        let image = try render(view, mode: mode)
        #expect(image.size.width == 390)
        #expect(image.size.height >= 844)
        #expect(hasVisibleContent(image))
        try write(image, name: "screen-ai-onboarding-\(mode.rawValue)")
    }

    @Test(arguments: PreviewMode.allCases)
    func rendersTheCoachUnavailableStateWithConnectAnAI(mode: PreviewMode) throws {
        let image = try render(CoachPreviewScreen(state: .serverUnavailable, mode: mode), mode: mode)
        #expect(hasVisibleContent(image))
        try write(image, name: "screen-ai-unavailable-coach-\(mode.rawValue)")
    }

    @Test(arguments: PreviewMode.allCases)
    func rendersThePlanUnavailableStateWithConnectAnAI(mode: PreviewMode) throws {
        let model = PlanGenerationViewModel(previewState: .error(.api(APIError(
            code: .featureUnavailable,
            message: "Training-plan generation is not configured on this server."
        ))))
        let image = try render(PlanGenerationScreen(model: model) {}, mode: mode)
        #expect(hasVisibleContent(image))
        try write(image, name: "screen-ai-unavailable-plan-\(mode.rawValue)")
    }

    @Test(arguments: PreviewMode.allCases)
    func rendersTheMealUnavailableStateWithConnectAnAI(mode: PreviewMode) throws {
        let model = FuelPreviewData.generateWeek(.error(.unavailable))
        let image = try render(
            FuelGenerateWeekSheet(model: model),
            mode: mode
        )
        #expect(hasVisibleContent(image))
        try write(image, name: "screen-ai-unavailable-meals-\(mode.rawValue)")
    }

    @Test(arguments: PreviewMode.allCases)
    func rendersTheReceiptUnavailableStateWithConnectAnAI(mode: PreviewMode) throws {
        let model = ShopPreviewSupport.receiptModel(state: .error(.unavailable))
        let image = try render(ShopReceiptScreen(model: model) {}, mode: mode)
        #expect(hasVisibleContent(image))
        try write(image, name: "screen-ai-unavailable-receipt-\(mode.rawValue)")
    }

    private func render<Content: View>(
        _ content: Content,
        mode: PreviewMode,
        width: CGFloat = 390
    ) throws -> UIImage {
        let root = content
            .background(mode.scheme.color(.surface).ignoresSafeArea())
            .foregroundStyle(mode.scheme.color(.onSurface))
            .fuelstrideScheme(mode.scheme)
            .dynamicTypeSize(mode.dynamicTypeSize)
            .designFrozen()
        let height: CGFloat = mode == .largestText ? 3400 : 2400
        let controller = UIHostingController(rootView: root)
        let window = UIWindow(frame: CGRect(x: 0, y: 0, width: width, height: height))
        window.rootViewController = controller
        window.makeKeyAndVisible()
        controller.view.frame = window.bounds
        controller.view.setNeedsLayout()
        controller.view.layoutIfNeeded()

        let format = UIGraphicsImageRendererFormat()
        format.scale = 1
        format.opaque = true
        let renderer = UIGraphicsImageRenderer(bounds: controller.view.bounds, format: format)
        let tallImage = renderer.image { context in
            window.layoutIfNeeded()
            if !controller.view.drawHierarchy(in: controller.view.bounds, afterScreenUpdates: true) {
                controller.view.layer.render(in: context.cgContext)
            }
        }
        window.isHidden = true
        return cropBottom(tallImage) ?? tallImage
    }

    private func cropBottom(_ image: UIImage) -> UIImage? {
        guard let cgImage = image.cgImage,
              let data = cgImage.dataProvider?.data,
              let bytes = CFDataGetBytePtr(data)
        else { return nil }
        let width = cgImage.width
        let height = cgImage.height
        let bytesPerPixel = cgImage.bitsPerPixel / 8
        guard bytesPerPixel >= 3, height > 8 else { return nil }
        let rowBytes = cgImage.bytesPerRow
        let referenceOffset = (height - 4) * rowBytes + 2 * bytesPerPixel
        let referenceRed = Int(bytes[referenceOffset])
        let referenceGreen = Int(bytes[referenceOffset + 1])
        let referenceBlue = Int(bytes[referenceOffset + 2])
        var lastContentRow = 0
        for row in stride(from: height - 1, through: 0, by: -1) {
            var differs = false
            for column in stride(from: 0, to: width, by: 4) {
                let offset = row * rowBytes + column * bytesPerPixel
                let delta = abs(Int(bytes[offset]) - referenceRed)
                    + abs(Int(bytes[offset + 1]) - referenceGreen)
                    + abs(Int(bytes[offset + 2]) - referenceBlue)
                if delta > 12 {
                    differs = true
                    break
                }
            }
            if differs {
                lastContentRow = row
                break
            }
        }
        let padding = Int(image.scale * 24)
        let minimumHeight = min(height, Int(image.scale * 844))
        let cropHeight = min(height, max(minimumHeight, lastContentRow + padding))
        guard cropHeight > 0,
              let cropped = cgImage.cropping(to: CGRect(x: 0, y: 0, width: width, height: cropHeight))
        else { return nil }
        return UIImage(cgImage: cropped, scale: image.scale, orientation: image.imageOrientation)
    }

    private func hasVisibleContent(_ image: UIImage) -> Bool {
        guard let cgImage = image.cgImage,
              let data = cgImage.dataProvider?.data,
              let bytes = CFDataGetBytePtr(data)
        else { return false }
        let bytesPerPixel = cgImage.bitsPerPixel / 8
        guard bytesPerPixel >= 3 else { return false }
        var firstRed = -1
        var firstGreen = -1
        var firstBlue = -1
        var distinct = 0
        for row in stride(from: 0, to: cgImage.height, by: 4) {
            for column in stride(from: 0, to: cgImage.width, by: 4) {
                let offset = row * cgImage.bytesPerRow + column * bytesPerPixel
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

    private func write(_ image: UIImage, name: String) throws {
        let directory = try outputDirectory()
        let data = try #require(image.pngData())
        try data.write(to: directory.appendingPathComponent("\(name).png"), options: .atomic)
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
}
