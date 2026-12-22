import Foundation

// Removed before this branch is ready: the live client arrives with "Google sign-in on the server".
extension APIClient {
    public func signInOptions() async -> APIResult<SignInOptions> {
        .failure(APIError(code: .featureUnavailable, message: "Not wired yet"))
    }

    public func beginGoogleSignIn(codeChallenge: String) async -> APIResult<GoogleSignInTicket> {
        .failure(APIError(code: .featureUnavailable, message: "Not wired yet"))
    }

    public func finishGoogleSignIn(code: String, codeVerifier: String) async -> APIResult<VerifyOtpResponse> {
        .failure(APIError(code: .featureUnavailable, message: "Not wired yet"))
    }
}
