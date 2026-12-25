import Foundation
import Testing
@testable import FuelstrideKit

/// The weekly review: what the card, the tiles and the screen make of the server's answer.
@MainActor
@Suite struct WeeklyReviewTests {
    private final class Marks: ReviewMarks, @unchecked Sendable {
        var opened: [String] = []

        func openedWeek() -> String? { opened.max() }

        func markOpened(_ weekStart: String) { opened.append(weekStart) }
    }

    /// The contract's own example: a great week.
    private func great() throws -> WeeklyReview {
        let data = try FixtureLoader.data(named: "get-weekly-review.response.json")
        return try JSONDecoder().decode(WeeklyReview.self, from: data)
    }

    /// A sick week, with one before it and one after.
    private func quiet(weekStart: String = "2026-12-07") throws -> WeeklyReview {
        try JSONDecoder().decode(WeeklyReview.self, from: Data("""
        {
          "weekStart": "\(weekStart)", "weekEnd": "2026-12-13", "previousWeekStart": "2026-11-30",
          "nextWeekStart": "2026-12-14", "quiet": true,
          "findings": [{ "rule": "quiet_week", "area": "recovery", "title": "A quiet week.", "detail": "Fine." }],
          "training": { "plannedSessions": 0, "doneSessions": 0, "recordedSessions": 0, "minutes": 0, "load": 0 },
          "meals": { "plannedMeals": 0, "plannedDays": 0 }, "loadWeeks": [], "readinessDays": []
        }
        """.utf8))
    }

    nonisolated private static func stream(_ updates: [Loadable<WeeklyReview>]) -> AsyncStream<Loadable<WeeklyReview>> {
        AsyncStream { continuation in
            updates.forEach { continuation.yield($0) }
            continuation.finish()
        }
    }

    private func text(_ value: Double, _ unit: ReviewUnit, outOf: Int? = nil) -> String {
        ReviewFigureText(ReviewFigure(value: value, unit: unit, outOf: outOf)).text
    }

    @Test func figuresReadPlainly() {
        #expect(text(3, .sessions, outOf: 4) == "3 of 4")
        #expect(text(1, .sessions) == "1 session")
        #expect(text(7, .percentChange) == "+7%")
        #expect(text(-12, .percentChange) == "−12%")
        #expect(text(-0.3, .kgChange) == "−0.3 kg")
        #expect(text(7, .days) == "7 days")
        #expect(text(14_250, .cents) == "$143")
    }

    @Test func tilesHoldWhatTheFindingsHaveNotSaid() throws {
        #expect(try ReviewText.tiles(great()).map(\.label) == ["Time", "Fitness", "Fatigue", "Weight", "Groceries"])
        // A week with nothing recorded shows no row of zeros.
        #expect(try ReviewText.tiles(quiet()).isEmpty)
    }

    @Test func theCardShowsLastWeekUntilItIsOpened() throws {
        let card = try #require(ReviewCard(review: great(), openedWeek: "2026-12-07", lastWeekStart: "2026-12-14"))
        #expect(card.eyebrow == "Week of 14/12/2026")
        #expect(card.headline == "Every session done.")
        #expect(card.area == .training)
        #expect(try ReviewCard(review: great(), openedWeek: "2026-12-14", lastWeekStart: "2026-12-14") == nil)
        // Offline on Monday the saved review is of an older week: old news.
        #expect(try ReviewCard(review: great(), openedWeek: nil, lastWeekStart: "2026-12-21") == nil)
        #expect(ReviewCard(review: nil, openedWeek: nil, lastWeekStart: "2026-12-14") == nil)
    }

    @Test func theNewestOpenedWeekIsKept() {
        let suite = "review-marks-\(UUID().uuidString)"
        defer { UserDefaults().removePersistentDomain(forName: suite) }
        let marks = DefaultsReviewMarks(suiteName: suite)
        #expect(marks.openedWeek() == nil)
        marks.markOpened("2026-12-14")
        marks.markOpened("2026-12-07")
        #expect(marks.openedWeek() == "2026-12-14")
    }

    @Test func theScreenOpensOnTheNewestWeekAndWalksBack() async throws {
        let (newest, before) = (try great(), try quiet())
        let marks = Marks()
        let model = WeeklyReviewViewModel(marks: marks) { week in
            Self.stream([.loading, .content(week == "2026-12-07" ? before : newest, isStale: false)])
        }
        await model.loadIfNeeded()
        #expect(model.state == .content(newest))
        await model.showNext()
        #expect(model.state == .content(newest))
        await model.showPrevious()
        #expect(model.state == .content(before))
        await model.showNext()
        #expect(model.state == .content(newest))
        #expect(marks.opened == ["2026-12-14", "2026-12-07", "2026-12-14"])
    }

    @Test func anAnswerOfNoReviewIsEmptyAndAFailureIsNot() async {
        let missing = LoadError.api(APIError(code: .notFound, message: "No finished week yet."))
        let marks = Marks()
        let none = WeeklyReviewViewModel(marks: marks) { _ in Self.stream([.loading, .error(missing)]) }
        await none.loadIfNeeded()
        #expect(none.state == .empty)
        let offline = WeeklyReviewViewModel(marks: marks) { _ in Self.stream([.loading, .error(.offline)]) }
        await offline.loadIfNeeded()
        #expect(offline.state == .failed(.offline))
        #expect(marks.opened.isEmpty)
    }

    @Test func aSavedCopyStaysWhenItCannotBeRefreshed() async throws {
        let review = try great()
        let model = WeeklyReviewViewModel(marks: Marks()) { _ in
            Self.stream([.loading, .content(review, isStale: true), .refreshFailed(.offline)])
        }
        await model.loadIfNeeded()
        #expect(model.state == .content(review))
        #expect(model.refreshFailure == .offline)
    }
}
