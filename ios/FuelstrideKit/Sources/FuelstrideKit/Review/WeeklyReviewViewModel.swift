import Foundation
import Observation

/// One finished week at a time, starting with the newest.
@MainActor
@Observable
public final class WeeklyReviewViewModel {
    public enum State: Equatable, Sendable {
        case loading
        case content(WeeklyReview)
        /// The first week has not ended yet.
        case empty
        case failed(LoadError)
    }

    public private(set) var state: State
    /// Why the week on screen is a saved copy.
    public private(set) var refreshFailure: LoadError?

    @ObservationIgnored private let load: @Sendable (String?) -> AsyncStream<Loadable<WeeklyReview>>
    @ObservationIgnored private let marks: any ReviewMarks
    @ObservationIgnored private var weekStart: String?
    @ObservationIgnored private var hasLoaded = false
    /// Counts the weeks asked for, so a slow answer for one already left is dropped.
    @ObservationIgnored private var request = 0

    public init(
        marks: any ReviewMarks = DefaultsReviewMarks(),
        load: @escaping @Sendable (String?) -> AsyncStream<Loadable<WeeklyReview>>
    ) {
        self.state = .loading
        self.marks = marks
        self.load = load
    }

    /// A fixed state for previews and rendered images.
    public init(previewState: State, refreshFailure: LoadError? = nil) {
        self.state = previewState
        self.refreshFailure = refreshFailure
        self.marks = DefaultsReviewMarks()
        self.load = { _ in AsyncStream { $0.finish() } }
        self.hasLoaded = true
    }

    public func loadIfNeeded() async {
        guard !hasLoaded else { return }
        await reload()
    }

    public func reload() async {
        hasLoaded = true
        request += 1
        let current = request
        state = .loading
        refreshFailure = nil
        for await update in load(weekStart) {
            guard current == request else { return }
            switch update {
            case .loading:
                continue
            case .content(let review, _):
                state = .content(review)
                marks.markOpened(review.weekStart)
            case .empty:
                state = .empty
            case .error(let error):
                state = error.isNotFound ? .empty : .failed(error)
            case .refreshFailed(let error):
                refreshFailure = error
            }
        }
    }

    public func showPrevious() async {
        await show(\.previousWeekStart)
    }

    public func showNext() async {
        await show(\.nextWeekStart)
    }

    private func show(_ week: KeyPath<WeeklyReview, String?>) async {
        guard case .content(let review) = state, let start = review[keyPath: week] else { return }
        weekStart = start
        await reload()
    }
}
