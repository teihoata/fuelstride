import Foundation

extension APIClient {
    public func requestOtp(email: String) async -> APIResult<OkResponse> {
        await perform(
            .post,
            path: "/v1/auth/otp/request",
            bodyData: encodeBody(RequestOtpBody(email: email)),
            auth: .none
        )
    }

    public func verifyOtp(email: String, code: String) async -> APIResult<VerifyOtpResponse> {
        let result: APIResult<VerifyOtpResponse> = await perform(
            .post,
            path: "/v1/auth/otp/verify",
            bodyData: encodeBody(VerifyOtpBody(email: email, code: code)),
            auth: .none
        )
        if case .success(let response) = result {
            await saveSession(AuthTokens(
                accessToken: response.accessToken,
                refreshToken: response.refreshToken
            ))
        }
        return result
    }

    public func refreshToken(refreshToken: String) async -> APIResult<AuthTokens> {
        let result: APIResult<AuthTokens> = await perform(
            .post,
            path: "/v1/auth/refresh",
            bodyData: encodeBody(RefreshTokenBody(refreshToken: refreshToken)),
            auth: .none
        )
        if case .success(let tokens) = result {
            await saveSession(tokens)
        }
        return result
    }

    public func logout(refreshToken: String) async -> APIResult<OkResponse> {
        let result: APIResult<OkResponse> = await perform(
            .post,
            path: "/v1/auth/logout",
            bodyData: encodeBody(LogoutBody(refreshToken: refreshToken)),
            auth: .none
        )
        if case .success = result {
            await clearSession()
        }
        return result
    }
}
