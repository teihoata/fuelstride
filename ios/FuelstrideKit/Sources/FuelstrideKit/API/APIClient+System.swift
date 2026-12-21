import Foundation

extension APIClient {
    public func healthz() async -> APIResult<HealthResponse> {
        await perform(.get, path: "/healthz", auth: .none)
    }

    public func readyz() async -> APIResult<ReadyResponse> {
        await perform(.get, path: "/readyz", auth: .none)
    }

    public func openapi() async -> APIResult<OpenApiDocument> {
        await perform(.get, path: "/v1/openapi.json", auth: .none)
    }

    public func getJob(id: String) async -> APIResult<Job> {
        await perform(.get, path: "/v1/jobs/\(id)")
    }
}
