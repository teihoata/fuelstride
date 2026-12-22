import SwiftUI
import Testing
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
@Suite(.serialized) struct CoachRenderTests {
    @Test(arguments: coachRenderCases)
    func rendersEveryCoachStateInLightDarkAndLargestText(renderCase: CoachRenderCase) async throws {
        let image = try await ScreenSnapshot.write(
            CoachPreviewScreen(state: renderCase.state, mode: renderCase.mode),
            name: "coach-\(renderCase.state.rawValue)",
            mode: renderCase.mode
        )
        #expect(image.size.width == ScreenSnapshot.width)
        #expect(ScreenSnapshot.hasVisibleContent(image), "Expected \(renderCase.description) to render")
    }
}
