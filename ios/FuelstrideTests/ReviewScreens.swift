import Foundation
import FuelstrideKit
import SwiftUI
import Testing
@testable import Fuelstride

/// Weeks as the server words them; the great one is the contract's own example.
enum ReviewSamples {
    static func great() throws -> WeeklyReview {
        try decode(UITestFixtures.responses["get-weekly-review.response.json"] ?? "")
    }

    /// A sick week: nothing recorded, and no number anywhere.
    static func quiet() throws -> WeeklyReview {
        try decode("""
        {
          "weekStart": "2026-12-14", "weekEnd": "2026-12-20", "previousWeekStart": "2026-12-07", "quiet": true,
          "findings": [{
            "rule": "quiet_week", "area": "recovery", "title": "A quiet week.",
            "detail": "Not much was recorded, and that is fine. Pick up from where you are."
          }],
          "suggestion": {
            "action": "plan_meals", "title": "Plan this week’s meals.",
            "detail": "There are no meals planned for this week yet.", "weekStart": "2026-12-21"
          },
          "training": { "plannedSessions": 0, "doneSessions": 0, "recordedSessions": 0, "minutes": 0, "load": 0 },
          "meals": { "plannedMeals": 0, "plannedDays": 0 }, "loadWeeks": [], "readinessDays": []
        }
        """)
    }

    private static func decode(_ json: String) throws -> WeeklyReview {
        try JSONDecoder().decode(WeeklyReview.self, from: Data(json.utf8))
    }
}

/// The weekly review in each of its states, and its card on Today, for the design review images.
@MainActor
enum ReviewScreens {
    static func register() {
        guard let great = try? ReviewSamples.great(), let quiet = try? ReviewSamples.quiet() else {
            Issue.record("The review samples do not decode")
            return
        }
        screen("content", .content(great))
        screen("content-whole", .content(great), fullHeight: true)
        screen("quiet", .content(quiet))
        screen("offline-saved", .content(great), failure: .offline)
        screen("loading", .loading)
        screen("empty", .empty)
        screen("error", .failed(.api(APIError(code: .internalError, message: "The server is unavailable."))))
        screen("error-offline", .failed(.offline))

        var today = TodayPreviewData.full
        today.review = ReviewCard(review: great, openedWeek: nil, lastWeekStart: great.weekStart)
        let content = today
        ScreenGallery.registerScreen("today-review-whole", fullHeight: true) {
            TodayContentColumn(
                model: TodayViewModel(previewState: .content(content, isStale: false)),
                content: content,
                topInset: 54,
                onOpenSettings: {},
                onOpenTab: { _ in }
            )
        }
    }

    private static func screen(
        _ name: String,
        _ state: WeeklyReviewViewModel.State,
        failure: LoadError? = nil,
        fullHeight: Bool = false
    ) {
        ScreenGallery.registerScreen("review-\(name)", fullHeight: fullHeight) {
            WeeklyReviewView(model: WeeklyReviewViewModel(previewState: state, refreshFailure: failure))
        }
    }
}

/// Last week's card on Today.
@MainActor
@Suite struct TodayReviewTests {
    /// Monday 21/12/2026 in Auckland, the day after the sample week ended.
    private func load(_ service: FakeTodayService, marks: FakeReviewMarks) async -> TodayViewModel {
        let model = TodayViewModel(service: service, reviewMarks: marks) { TestFixtures.now }
        await model.loadIfNeeded()
        return model
    }

    private func shown(_ model: TodayViewModel) throws -> TodayContent {
        guard case .content(let content, _) = model.state else {
            Issue.record("Expected content state")
            throw LoadError.offline
        }
        return content
    }

    @Test func theCardShowsUntilTheReviewIsOpened() async throws {
        let service = FakeTodayService()
        service.reviewStream = TestFixtures.stream([.content(try ReviewSamples.great(), isStale: false)])
        let marks = FakeReviewMarks()
        let model = await load(service, marks: marks)
        #expect(try shown(model).review?.headline == "Every session done.")

        marks.markOpened("2026-12-14")
        model.recomputeState()
        if case .content(let content, _) = model.state {
            #expect(content.review == nil)
        }
    }

    @Test func aReviewThatDoesNotLoadNeverFailsToday() async throws {
        let service = FakeTodayService()
        service.workoutsStream = TestFixtures.stream([
            .content(WorkoutListResponse(items: [try TestFixtures.workout()], nextCursor: nil), isStale: false)
        ])
        service.reviewStream = TestFixtures.stream([.error(.offline)])
        #expect(try shown(await load(service, marks: FakeReviewMarks())).review == nil)
    }

    @Test func theCoachTakesAWaitingQuestionOnce() {
        let before = CoachDraft.shared.asks
        CoachDraft.shared.ask("How was my week?")
        CoachDraft.shared.ask("How was my week?")
        #expect(CoachDraft.shared.asks == before + 2)
        #expect(CoachDraft.shared.take() == "How was my week?")
        #expect(CoachDraft.shared.take() == nil)
    }
}
