import Foundation
#if canImport(FoundationNetworking)
import FoundationNetworking
#endif

/// Owns the session tokens and performs a single refresh at a time, so
/// concurrent requests that hit an expired access token share one refresh.
public actor AuthCoordinator {
    private let tokenStore: any TokenStore
    private let transport: any HTTPTransport
    private let baseURL: URL
    private let encoder = JSONEncoder()
    private let decoder = StrictJSONDecoder()
    private var refreshTask: Task<AuthTokens, Error>?
    private let onSessionEnded: @Sendable () -> Void

    /// Internal state for deterministic single-flight tests.
    var isRefreshing: Bool {
        refreshTask != nil
    }

    init(
        tokenStore: any TokenStore,
        transport: any HTTPTransport,
        baseURL: URL,
        onSessionEnded: @escaping @Sendable () -> Void = {}
    ) {
        self.onSessionEnded = onSessionEnded
        self.tokenStore = tokenStore
        self.transport = transport
        self.baseURL = baseURL
    }

    func loadTokens() async -> AuthTokens? {
        try? await tokenStore.loadTokens()
    }

    /// Says the session is over when there is none stored. A store that cannot be read just now,
    /// as on a locked phone, says nothing.
    func reportIfSignedOut() async {
        do {
            if try await tokenStore.loadTokens() == nil {
                onSessionEnded()
            }
        } catch {}
    }

    func saveTokens(_ tokens: AuthTokens) async throws {
        try await tokenStore.saveTokens(tokens)
    }

    func clearTokens() async throws {
        try await tokenStore.clearTokens()
    }

    /// Refreshes the session once. If another caller already refreshed past
    /// `failedAccessToken`, the newer tokens are returned without a new call.
    func refresh(failedAccessToken: String? = nil) async throws -> AuthTokens {
        if let existing = refreshTask {
            return try await existing.value
        }
        let task = Task {
            try await self.runRefresh(failedAccessToken: failedAccessToken)
        }
        refreshTask = task
        return try await task.value
    }

    private func runRefresh(failedAccessToken: String?) async throws -> AuthTokens {
        defer { refreshTask = nil }
        guard let current = try? await tokenStore.loadTokens() else {
            throw APIError(code: .unauthorized, message: "Not signed in")
        }
        if let failedAccessToken, current.accessToken != failedAccessToken {
            return current
        }
        return try await performRefresh(with: current)
    }

    private func performRefresh(with current: AuthTokens) async throws -> AuthTokens {
        let body = RefreshTokenBody(refreshToken: current.refreshToken)
        guard let data = try? encoder.encode(body),
              let url = URL(string: "/v1/auth/refresh", relativeTo: baseURL)?.absoluteURL
        else {
            throw APIError(code: .internalError, message: "Could not build the refresh request")
        }
        var request = URLRequest(url: url)
        request.httpMethod = HTTPMethod.post.rawValue
        request.setValue("application/json", forHTTPHeaderField: "Accept")
        request.setValue("application/json", forHTTPHeaderField: "Content-Type")
        request.httpBody = data
        let responseData: Data
        let response: HTTPURLResponse
        do {
            (responseData, response) = try await transport.data(for: request)
        } catch let error as URLError where APIError.isOffline(error) {
            throw error
        } catch {
            throw APIError(code: .upstreamError, message: "Could not reach Fuelstride to refresh the session")
        }
        if (200..<300).contains(response.statusCode) {
            do {
                let tokens = try decoder.decode(AuthTokens.self, from: responseData)
                try await tokenStore.saveTokens(tokens)
                return tokens
            } catch {
                throw APIError(
                    code: .internalError,
                    message: "The server returned an unexpected refresh response",
                    statusCode: response.statusCode
                )
            }
        }
        let errorBody = try? decoder.decode(APIErrorBody.self, from: responseData)
        let refused = errorBody.map { $0.error.code == .unauthorized || $0.error.code == .forbidden }
            ?? (response.statusCode == 401 || response.statusCode == 403)
        if refused {
            // Another holder of this store may have used the token first and saved a new one.
            if let latest = try? await tokenStore.loadTokens(), latest.refreshToken != current.refreshToken {
                return latest
            }
            try? await tokenStore.clearTokens()
            onSessionEnded()
        }
        if let errorBody {
            throw APIError(detail: errorBody.error, statusCode: response.statusCode)
        }
        throw APIError(
            code: APIError.code(forStatus: response.statusCode),
            message: "Could not refresh the session",
            statusCode: response.statusCode
        )
    }
}
