import FuelstrideDesign
import FuelstrideKit
import SwiftUI
import Testing
@testable import Fuelstride

/// Registers every Train screen and state, then renders each in light, dark and largest text.
@MainActor
enum TrainScreens {
    private static let failure = LoadError.api(
        APIError(code: .internalError, message: "The server is unavailable.")
    )

    static func register() {
        registerRoot()
        registerDetails()
        registerGeneration()
    }

    private static func root(_ name: String, _ state: TrainScreenState, fullHeight: Bool = false) {
        ScreenGallery.registerScreen("train-\(name)", fullHeight: fullHeight) {
            TrainScreen(model: TrainViewModel(previewState: state)) { _ in }
                .environment(\.previewGoalState, .goal(GoalRenderData.goal))
        }
    }

    private static func registerRoot() {
        let content = TrainScreenState.content(TrainPreviewData.content, isStale: false)
        root("content", content)
        root("content-full", content, fullHeight: true)
        root("noplan", .content(TrainPreviewData.noPlanContent, isStale: false), fullHeight: true)
        root("offline-saved", .content(TrainPreviewData.content, isStale: true))
        ScreenGallery.registerScreen("train-refresh-failed") {
            let model = TrainViewModel(previewState: content)
            model.refreshes = RefreshTracker(failure: .api(APIError(code: .internalError, message: "Broke")))
            return TrainScreen(model: model) { _ in }
                .environment(\.previewGoalState, .goal(GoalRenderData.goal))
        }
        root("loading", .loading)
        root("empty", .empty)
        root("error", .error(failure))
        root("offline", .error(.offline))
    }

    private static func registerDetails() {
        let workouts: [(String, WorkoutDetailState)] = [
            ("content", .content(TrainDetailPreviewData.workout)),
            ("nozones", .content(TrainDetailPreviewData.workoutWithoutZones)),
            ("loading", .loading),
            ("empty", .empty),
            ("error", .error(failure)),
            ("offline", .error(.offline))
        ]
        for (name, state) in workouts {
            ScreenGallery.registerScreen("workout-\(name)", fullHeight: name == "content") {
                WorkoutDetailView(model: WorkoutDetailViewModel(previewState: state))
            }
        }
        let planned: [(String, PlannedWorkoutDetailState)] = [
            ("content", .content(TrainDetailPreviewData.planned)),
            ("loading", .loading),
            ("empty", .empty),
            ("error", .error(failure)),
            ("offline", .error(.offline))
        ]
        for (name, state) in planned {
            ScreenGallery.registerScreen("planned-\(name)", fullHeight: name == "content") {
                PlannedWorkoutDetailView(model: PlannedWorkoutDetailViewModel(previewState: state))
            }
        }
    }

    private static func registerGeneration() {
        let states: [(String, PlanGenerationState)] = [
            ("goal", .goal(PlanGenerationPreviewData.goal)),
            ("progress", .generating("Building your plan…")),
            ("review", .review(PlanGenerationPreviewData.review)),
            ("accepted", .accepted("Your new plan is active.")),
            ("rejected", .rejected("Proposal rejected. Your current plan is unchanged.")),
            ("loading", .loading),
            ("empty", .empty),
            ("failed", .error(failure)),
            ("offline", .error(.offline))
        ]
        for (name, state) in states {
            ScreenGallery.registerScreen("generate-\(name)", fullHeight: name == "review") {
                PlanGenerationScreen(model: PlanGenerationViewModel(previewState: state)) {}
            }
        }
    }
}

@MainActor
@Suite struct TrainScreenRenderTests {
    @Test func rendersEveryTrainScreen() throws {
        TrainScreens.register()
        // The shared harness renders and writes every registered screen.
        try DesignRenderTests().rendersEveryRegisteredScreenInEveryMode()
        #expect(ScreenGallery.entries.contains { $0.name == "train-content" })
    }
}
