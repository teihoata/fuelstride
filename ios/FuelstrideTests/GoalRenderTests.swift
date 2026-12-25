import FuelstrideKit
import SwiftUI
import Testing
@testable import Fuelstride

/// Goals as the server sends them: the Kit's models can only be decoded.
enum GoalRenderData {
    static let goal = decode("""
        "kind": "event", "title": "Auckland Half Marathon", "sport": "run", "targetDate": "2027-04-18",
        "availability": { "daysPerWeek": 4, "minutesPerDay": [45, 0, 60, 0, 45, 90, 0] }
        """)

    static let weightGoal = decode("""
        "kind": "weight", "title": "Race weight", "targetValue": 68,
        "availability": { "daysPerWeek": 3, "minutesPerDay": [45, 0, 45, 0, 45, 0, 0] }
        """)

    private static func decode(_ fields: String) -> Goal {
        let json = """
        {
          "id": "01936c8e-1c2a-7000-8000-000000000002",
          "userId": "01936c8e-1c2a-7000-8000-000000000001",
          "constraints": [], "status": "active",
          \(fields)
        }
        """
        // Fixed text in this file: a mistake in it should stop the test run.
        // swiftlint:disable:next force_try
        return try! JSONDecoder().decode(Goal.self, from: Data(json.utf8))
    }
}

enum GoalRenderState: String, CaseIterable, Sendable {
    case content, weight, adding, offline, loading, error, saveError, saved
}

private struct RenderGoalService: OnboardingGoalService {
    let saved: Goal?

    func currentGoal() async -> APIResult<GoalCurrentResponse> {
        .success(GoalCurrentResponse(goal: nil))
    }

    func createGoal(_ body: GoalCreateBody) async -> APIResult<Goal> { .offline }

    func updateGoal(id: String, _ body: GoalUpdateBody) async -> APIResult<Goal> {
        saved.map { .success($0) } ?? .offline
    }

    func generateTrainingPlan(goalId: String) async -> APIResult<JobAcceptedResponse> { .offline }
}

@MainActor
struct GoalRenderTests {
    @Test(arguments: GoalRenderState.allCases, PreviewMode.allCases)
    func rendersTheGoalSheet(state: GoalRenderState, mode: PreviewMode) async throws {
        let model = await model(state)
        // The app always has a plan service here: without one the offer after saving is hidden.
        let feature = GoalFeature(
            goals: RenderGoalService(saved: nil),
            current: { AsyncStream { $0.finish() } },
            saved: { _ in },
            training: FakeTrainService()
        )
        let view = SettingsPreviewHost(mode) {
            GoalEditorSheet(model: model, feature: feature) {}
        }
        let image = try await ScreenSnapshot.write(view, name: "goal-\(state.rawValue)", mode: mode)
        #expect(ScreenSnapshot.hasVisibleContent(image), "Expected \(state.rawValue) to render")
    }

    private func model(_ state: GoalRenderState) async -> GoalEditorViewModel {
        let goal = state == .weight ? GoalRenderData.weightGoal : GoalRenderData.goal
        let answer = GoalCurrentResponse(goal: state == .adding ? nil : goal)
        let updates: [Loadable<GoalCurrentResponse>] = switch state {
        case .loading: []
        case .error: [.error(.offline)]
        case .offline: [.content(answer, isStale: true), .refreshFailed(.offline)]
        default: [.content(answer, isStale: false)]
        }
        let model = GoalEditorViewModel(
            goals: RenderGoalService(saved: state == .saved ? goal : nil),
            // A trailing closure would bind to `onSaved`.
            // swiftlint:disable:next trailing_closure
            current: {
                AsyncStream { continuation in
                    updates.forEach { continuation.yield($0) }
                    continuation.finish()
                }
            }
        )
        // The loading state is the model before anything has answered.
        guard state != .loading else { return model }
        await model.load()
        if state == .saved || state == .saveError {
            model.form.title = "Rotorua Marathon"
            await model.save()
        }
        return model
    }
}
