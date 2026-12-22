import Foundation

extension APIClient {
    public func getAiSettings() async -> APIResult<AiSettingsResponse> {
        await perform(.get, path: "/v1/settings/ai")
    }

    public func updateAiSettings(_ body: UpdateAiSettingsBody) async -> APIResult<AiSettingsResponse> {
        await perform(.put, path: "/v1/settings/ai", bodyData: encodeBody(body))
    }

    public func deleteAiSettings() async -> APIResult<EmptyResponse> {
        await perform(.delete, path: "/v1/settings/ai")
    }
}
