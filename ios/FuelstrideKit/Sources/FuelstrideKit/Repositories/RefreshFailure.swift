import Foundation

public extension LoadError {
    /// The server answered that the thing asked for does not exist: an answer, not a fault.
    var isNotFound: Bool {
        if case .api(let error) = self { return error.code == .notFound }
        return false
    }
}

/// The words for a refresh that failed while saved data stays on screen. One wording for every
/// screen, and "offline" only when the phone has no connection.
public enum RefreshCopy {
    public static let retry = "Try again"

    public static func message(for failure: LoadError) -> String {
        switch failure {
        case .offline:
            "You're offline. Showing saved data."
        case .api(let error) where error.code == .unauthorized:
            "Your sign-in has expired. Showing saved data."
        case .api:
            "Couldn't refresh. Showing saved data."
        }
    }
}

/// Which of a screen's streams failed to refresh. A screen reads several, and the message stays
/// until every one that failed has loaded again.
public struct RefreshTracker: Equatable, Sendable {
    private var failures: [String: LoadError] = [:]

    public init() {}

    /// A screen that starts on saved data it could not refresh, for previews.
    public init(failure: LoadError) {
        failures = ["": failure]
    }

    /// The failure to show: offline first, since it explains the others.
    public var failure: LoadError? {
        if failures.values.contains(.offline) { return .offline }
        return failures.keys.sorted().first.flatMap { failures[$0] }
    }

    /// Notes one update of the stream called `key`. Returns true when the update only reports a
    /// failed refresh, so the caller keeps the state it has.
    @discardableResult
    public mutating func record<Value: Sendable>(_ key: String, _ update: Loadable<Value>) -> Bool {
        switch update {
        case .refreshFailed(let error):
            failures[key] = error
            return true
        case .loading:
            return false
        case .content(_, let isStale):
            if !isStale { failures[key] = nil }
            return false
        case .empty, .error:
            failures[key] = nil
            return false
        }
    }
}

/// One request that failed, for the device log. No query, body, identifier or server message.
public struct RequestFailure: Equatable, Sendable, CustomStringConvertible {
    public let method: String
    public let path: String
    public let code: String
    public let status: Int?

    public init(method: String, path: String, code: String, status: Int?) {
        self.method = method
        self.path = path
            .split(separator: "/", omittingEmptySubsequences: false)
            .map { $0.contains(where: \.isNumber) && $0 != "v1" ? ":id" : String($0) }
            .joined(separator: "/")
        self.code = code
        self.status = status
    }

    public var description: String {
        let http = status.map { ", HTTP \($0)" } ?? ""
        return "\(method) \(path) failed: \(code)\(http)"
    }
}
