import Foundation

/// Cached-first, then fresh access to provider connections.
public struct ConnectionsRepository: Sendable {
    let api: APIClient
    let cache: any CacheStore
    let loader: RepositoryLoader

    public init(
        api: APIClient,
        cache: any CacheStore,
        now: @escaping @Sendable () -> Date = { Date() }
    ) {
        self.api = api
        self.cache = cache
        self.loader = RepositoryLoader(cache: cache, now: now, hasConnection: api.hasConnection)
    }

    public func connections(
        query: PaginationQuery = PaginationQuery()
    ) -> AsyncStream<Loadable<ConnectionListResponse>> {
        loader.stream(
            key: cacheKey("connections.list", query: query),
            isEmpty: { $0.items.isEmpty },
            fetch: { [api] in
                await api.listConnections(query: query)
            }
        )
    }

    public func startConnection(provider: SourceId) async -> APIResult<ConnectionStartResponse> {
        await api.startConnection(provider: provider)
    }

    public func connectionCallback(
        provider: SourceId,
        code: String? = nil,
        state: String,
        error: String? = nil
    ) async -> APIResult<Connection> {
        await api.connectionCallback(provider: provider, code: code, state: state, error: error)
    }

    public func deleteConnection(provider: SourceId) async -> APIResult<EmptyResponse> {
        await api.deleteConnection(provider: provider)
    }
}
