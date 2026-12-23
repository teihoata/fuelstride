import Foundation

/// A failure that prevents a repository from showing fresh data.
public enum LoadError: Error, Equatable, Sendable {
    case offline
    case api(APIError)
}

/// One state emitted by a repository stream.
public enum Loadable<Value: Sendable>: Sendable {
    case loading
    case content(Value, isStale: Bool)
    case empty
    case error(LoadError)
    /// Follows saved content that could not be refreshed: the content stands.
    case refreshFailed(LoadError)
}

extension Loadable: Equatable where Value: Equatable {}

func cacheKey<Query: Encodable>(_ prefix: String, query: Query) -> String {
    guard let data = try? JSONEncoder().encode(query) else { return prefix }
    return "\(prefix).\(data.base64EncodedString())"
}

/// Shared stale-while-revalidate loader: emits cached data first with
/// `isStale: true`, then fresh data with `isStale: false`. When the fetch fails the saved value
/// stands and `refreshFailed` says why, except `not_found`, which is an answer: the saved value
/// is removed and the error emitted.
public struct RepositoryLoader: Sendable {
    let cache: any CacheStore
    let now: @Sendable () -> Date
    let hasConnection: @Sendable () -> Bool

    public init(
        cache: any CacheStore,
        now: @escaping @Sendable () -> Date = { Date() },
        hasConnection: @escaping @Sendable () -> Bool = { false }
    ) {
        self.cache = cache
        self.now = now
        self.hasConnection = hasConnection
    }

    public func stream<Value: Codable & Sendable>(
        key: String,
        isEmpty: @escaping @Sendable (Value) -> Bool = { _ in false },
        fetch: @escaping @Sendable () async -> APIResult<Value>
    ) -> AsyncStream<Loadable<Value>> {
        AsyncStream { continuation in
            let task = Task {
                continuation.yield(.loading)
                var hadCached = false
                if let entry = try? await cache.entry(forKey: key),
                   let cached = try? JSONDecoder().decode(Value.self, from: entry.data) {
                    hadCached = true
                    continuation.yield(.content(cached, isStale: true))
                }
                let result = await fetch()
                switch result {
                case .success(let value):
                    if let data = try? JSONEncoder().encode(value) {
                        try? await cache.set(CachedEntry(data: data, fetchedAt: now()), forKey: key)
                    }
                    if isEmpty(value) {
                        continuation.yield(.empty)
                    } else {
                        continuation.yield(.content(value, isStale: false))
                    }
                case .failure(let error) where error.code == .notFound:
                    try? await cache.remove(forKey: key)
                    continuation.yield(.error(.api(error)))
                case .failure(let error):
                    continuation.yield(hadCached ? .refreshFailed(.api(error)) : .error(.api(error)))
                case .offline:
                    let error = offlineError()
                    continuation.yield(hadCached ? .refreshFailed(error) : .error(error))
                }
                continuation.finish()
            }
            continuation.onTermination = { _ in task.cancel() }
        }
    }

    /// A server that cannot be reached is not the same as a phone with no connection.
    private func offlineError() -> LoadError {
        guard hasConnection() else { return .offline }
        return .api(APIError(code: .upstreamError, message: "Could not reach Fuelstride"))
    }
}
