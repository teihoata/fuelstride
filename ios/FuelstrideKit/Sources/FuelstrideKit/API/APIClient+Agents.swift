import Foundation

extension APIClient {
    public func listAccessTokens(
        query: PaginationQuery = PaginationQuery()
    ) async -> APIResult<AccessTokenListResponse> {
        await perform(.get, path: "/v1/access-tokens", queryItems: queryItems(query))
    }

    public func createAccessToken(
        _ body: AccessTokenCreateBody
    ) async -> APIResult<AccessTokenCreateResponse> {
        await perform(.post, path: "/v1/access-tokens", bodyData: encodeBody(body))
    }

    public func deleteAccessToken(id: String) async -> APIResult<EmptyResponse> {
        await perform(.delete, path: "/v1/access-tokens/\(id)")
    }

    public func mcp(
        _ body: McpRequestBody,
        accessToken: String
    ) async -> APIResult<McpResponse> {
        await perform(.post, path: "/mcp", bodyData: encodeBody(body), auth: .bearer(accessToken))
    }
}
