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
}

extension Loadable: Equatable where Value: Equatable {}

func cacheKey<Query: Encodable>(_ prefix: String, query: Query) -> String {
    guard let data = try? JSONEncoder().encode(query) else { return prefix }
    return "\(prefix).\(data.base64EncodedString())"
}

/// Shared stale-while-revalidate loader: emits cached data first with
/// `isStale: true`, then fresh data with `isStale: false`.
public struct RepositoryLoader: Sendable {
    let cache: any CacheStore
    let now: @Sendable () -> Date

    public init(cache: any CacheStore, now: @escaping @Sendable () -> Date = { Date() }) {
        self.cache = cache
        self.now = now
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
                case .failure(let error):
                    if !hadCached {
                        continuation.yield(.error(.api(error)))
                    }
                case .offline:
                    if !hadCached {
                        continuation.yield(.error(.offline))
                    }
                }
                continuation.finish()
            }
            continuation.onTermination = { _ in task.cancel() }
        }
    }
}
