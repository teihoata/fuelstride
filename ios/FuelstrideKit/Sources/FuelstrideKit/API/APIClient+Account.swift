import Foundation

extension APIClient {
    public func getMe() async -> APIResult<MeResponse> {
        await perform(.get, path: "/v1/me")
    }

    public func updateMe(_ body: UpdateMeBody) async -> APIResult<MeResponse> {
        await perform(.patch, path: "/v1/me", bodyData: encodeBody(body))
    }

    public func getConsent() async -> APIResult<Consent> {
        await perform(.get, path: "/v1/me/consent")
    }

    public func updateConsent(_ body: UpdateConsentBody) async -> APIResult<Consent> {
        await perform(.put, path: "/v1/me/consent", bodyData: encodeBody(body))
    }

    public func exportAccount() async -> APIResult<AccountExportResponse> {
        await perform(.get, path: "/v1/me/export")
    }

    public func deleteAccount() async -> APIResult<EmptyResponse> {
        await perform(.delete, path: "/v1/me")
    }
}
