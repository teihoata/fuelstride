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
        registerMove(content)
        root("loading", .loading)
        root("empty", .empty)
        root("error", .error(failure))
        root("offline", .error(.offline))
    }

    private static func registerMove(_ content: TrainScreenState) {
        let row = TrainPreviewData.plannedRow
        ScreenGallery.registerScreen("train-moved", fullHeight: true) {
            let model = TrainViewModel(previewState: content)
            model.moved = TrainMove(workoutId: row.id, from: "2026-12-21", to: row.date)
            return TrainScreen(model: model) { _ in }
                .environment(\.previewGoalState, .goal(GoalRenderData.goal))
        }
        var picker = TrainMovePicker(workoutId: row.id, title: row.title, from: row.date)
        picker.phase = .choose(dates: ["2026-12-23", "2026-12-24", "2026-12-27"], unavailable: nil)
        var offline = picker
        offline.error = "Couldn't move it: no connection to Fuelstride. It's still on Tuesday 22/12/2026."
        var none = picker
        none.phase = .choose(dates: [], unavailable: "No other day in this plan week is free for this session.")
        for (name, state) in [("move", picker), ("move-offline", offline), ("move-none", none)] {
            ScreenGallery.registerScreen("train-\(name)") {
                let model = TrainViewModel(previewState: content)
                model.movePicker = state
                return TrainMoveSheet(model: model)
            }
        }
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
