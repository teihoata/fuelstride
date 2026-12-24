import Foundation
import FuelstrideKit

/// Why a Fuel screen could not load its data.
enum FuelScreenError: Equatable, Sendable {
    case offline
    case unavailable
    case api(String)
    /// No week passed the server's checks: the message says which choices to relax.
    case noWeekFits(String)

    init(_ error: LoadError) {
        switch error {
        case .offline:
            self = .offline
        case .api(let apiError):
            self = Self(apiError)
        }
    }

    init(_ error: APIError) {
        self = error.code == .featureUnavailable ? .unavailable : .api(error.message)
    }

    init(_ error: APIErrorDetail) {
        self = error.code == .featureUnavailable ? .unavailable : .api(error.message)
    }

    var title: String {
        switch self {
        case .offline: "You're offline"
        case .unavailable: "No AI connected yet"
        case .api: "Something went wrong"
        case .noWeekFits: "No week fits yet"
        }
    }

    var message: String {
        switch self {
        case .offline:
            "Reconnect to load the latest from Fuelstride."
        case .unavailable:
            "Add your own Gemini or Claude key to use AI features."
        case .api(let message), .noWeekFits(let message):
            message
        }
    }

    /// Whether this error means the resource simply does not exist.
    static func isNotFound(_ error: LoadError) -> Bool {
        if case .api(let apiError) = error {
            return apiError.code == .notFound
        }
        return false
    }
}

/// One state shape per Fuel screen: loading, content (fresh or stale), empty or error.
enum FuelScreenState<Value: Equatable & Sendable>: Equatable, Sendable {
    case loading
    case content(Value, isStale: Bool)
    case empty
    case error(FuelScreenError)
}

/// Reads a repository stream to its final state, and why the saved value could not be refreshed.
func settledState<Value: Sendable>(
    _ stream: AsyncStream<Loadable<Value>>
) async -> (state: Loadable<Value>, failure: LoadError?) {
    var last: Loadable<Value> = .loading
    var failure: LoadError?
    for await state in stream {
        if case .refreshFailed(let error) = state {
            failure = error
        } else {
            last = state
        }
    }
    return (last, failure)
}

/// Reads a repository stream to its final state.
func lastLoadableState<Value: Sendable>(
    _ stream: AsyncStream<Loadable<Value>>
) async -> Loadable<Value> {
    await settledState(stream).state
}

/// Maps a final repository loadable into the shared screen state.
func screenState<Value: Equatable & Sendable>(
    from loadable: Loadable<Value>,
    isEmpty: (Value) -> Bool = { _ in false }
) -> FuelScreenState<Value> {
    switch loadable {
    case .loading, .refreshFailed:
        return .loading
    case .empty:
        return .empty
    case .error(let error):
        if FuelScreenError.isNotFound(error) {
            return .empty
        }
        return .error(FuelScreenError(error))
    case .content(let value, let isStale):
        if isEmpty(value) {
            return .empty
        }
        return .content(value, isStale: isStale)
    }
}
