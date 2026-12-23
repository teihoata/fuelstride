import Foundation

extension APIClient {
    public func listConnections(
        query: PaginationQuery = PaginationQuery()
    ) async -> APIResult<ConnectionListResponse> {
        await perform(.get, path: "/v1/connections", queryItems: queryItems(query))
    }

    public func startConnection(provider: SourceId) async -> APIResult<ConnectionStartResponse> {
        await perform(.post, path: "/v1/connections/\(provider.rawValue)/start")
    }

    public func setConnectionKey(provider: SourceId, _ body: ConnectionKeyBody) async -> APIResult<Connection> {
        await perform(.put, path: "/v1/connections/\(provider.rawValue)/key", bodyData: encodeBody(body))
    }

    public func connectionCallback(
        provider: SourceId,
        code: String? = nil,
        state: String,
        error: String? = nil
    ) async -> APIResult<Connection> {
        let query = ConnectionCallbackQuery(code: code, state: state, error: error)
        return await perform(
            .get,
            path: "/v1/connections/\(provider.rawValue)/callback",
            queryItems: queryItems(query),
            auth: .none
        )
    }

    public func deleteConnection(provider: SourceId) async -> APIResult<EmptyResponse> {
        await perform(.delete, path: "/v1/connections/\(provider.rawValue)")
    }

    public func providerWebhook(
        provider: SourceId,
        body: [String: JSONValue],
        headers: [String: String] = [:]
    ) async -> APIResult<OkResponse> {
        await perform(
            .post,
            path: "/v1/webhooks/\(provider.rawValue)",
            bodyData: encodeBody(body),
            auth: .none,
            extraHeaders: headers
        )
    }
}
