import Foundation
#if canImport(FoundationNetworking)
import FoundationNetworking
#endif

/// The Fuelstride API client. Covers every route in `contracts/openapi.json`
/// and returns typed results: success, a contract error code, or offline.
public final class APIClient: Sendable {
    public let baseURL: URL
    let transport: any HTTPTransport
    let tokenStore: any TokenStore
    let authCoordinator: AuthCoordinator
    let decoder = StrictJSONDecoder()
    /// Whether the phone has a network connection, as far as the app can tell.
    let hasConnection: @Sendable () -> Bool
    let onFailure: @Sendable (RequestFailure) -> Void

    public init(
        baseURL: URL,
        transport: any HTTPTransport = URLSessionTransport(),
        tokenStore: any TokenStore = InMemoryTokenStore(),
        hasConnection: @escaping @Sendable () -> Bool = { false },
        onFailure: @escaping @Sendable (RequestFailure) -> Void = { _ in },
        onSessionEnded: @escaping @Sendable () -> Void = {}
    ) {
        self.hasConnection = hasConnection
        self.onFailure = onFailure
        self.baseURL = baseURL
        self.transport = transport
        self.tokenStore = tokenStore
        self.authCoordinator = AuthCoordinator(
            tokenStore: tokenStore,
            transport: transport,
            baseURL: baseURL,
            onSessionEnded: onSessionEnded
        )
    }

    /// Saves the session tokens after sign-in.
    public func saveSession(_ tokens: AuthTokens) async {
        try? await authCoordinator.saveTokens(tokens)
    }

    /// Reads the current session tokens.
    public func loadSession() async -> AuthTokens? {
        await authCoordinator.loadTokens()
    }

    /// Clears the session tokens on sign-out.
    public func clearSession() async {
        try? await authCoordinator.clearTokens()
    }
}

enum RequestAuth: Sendable {
    case none
    case session
    case bearer(String)
}

/// Empty response body for routes that return 204 No Content.
public struct EmptyResponse: Codable, Equatable, Sendable {
    public init() {}
}

extension APIClient {
    func makeURL(path: String, queryItems: [URLQueryItem]) -> URL? {
        var components = URLComponents(url: baseURL, resolvingAgainstBaseURL: false)
        var basePath = components?.path ?? ""
        while basePath.hasSuffix("/") {
            basePath.removeLast()
        }
        components?.path = basePath + path
        components?.queryItems = queryItems.isEmpty ? nil : queryItems
        return components?.url
    }

    func encodeBody<T: Encodable>(_ body: T) -> Data? {
        try? JSONEncoder().encode(body)
    }

    func queryItems<T: Encodable>(_ query: T) -> [URLQueryItem] {
        guard let data = try? JSONEncoder().encode(query),
              let value = try? JSONDecoder().decode(JSONValue.self, from: data),
              case .object(let dictionary) = value
        else {
            return []
        }
        return dictionary.keys.sorted().compactMap { name in
            guard let value = dictionary[name] else { return nil }
            switch value {
            case .null:
                return nil
            case .string(let text):
                return URLQueryItem(name: name, value: text)
            case .bool(let flag):
                return URLQueryItem(name: name, value: flag ? "true" : "false")
            case .int(let number):
                return URLQueryItem(name: name, value: String(number))
            case .double(let number):
                return URLQueryItem(name: name, value: String(number))
            case .array, .object:
                return nil
            }
        }
    }

    func perform<Response: Decodable & Sendable>(
        _ method: HTTPMethod,
        path: String,
        queryItems: [URLQueryItem] = [],
        bodyData: Data? = nil,
        auth: RequestAuth = .session,
        extraHeaders: [String: String] = [:]
    ) async -> APIResult<Response> {
        let result: APIResult<Response> = await send(
            method,
            path: path,
            queryItems: queryItems,
            bodyData: bodyData,
            auth: auth,
            extraHeaders: extraHeaders
        )
        switch result {
        case .success:
            break
        case .failure(let error):
            let code = error.code.rawValue
            onFailure(RequestFailure(method: method.rawValue, path: path, code: code, status: error.statusCode))
        case .offline:
            onFailure(RequestFailure(method: method.rawValue, path: path, code: "no response", status: nil))
        }
        return result
    }

    private func send<Response: Decodable & Sendable>(
        _ method: HTTPMethod,
        path: String,
        queryItems: [URLQueryItem] = [],
        bodyData: Data? = nil,
        auth: RequestAuth = .session,
        extraHeaders: [String: String] = [:]
    ) async -> APIResult<Response> {
        guard let url = makeURL(path: path, queryItems: queryItems) else {
            return .failure(APIError(code: .internalError, message: "Invalid API path"))
        }
        switch auth {
        case .none:
            return await execute(
                method: method,
                url: url,
                bodyData: bodyData,
                accessToken: nil,
                extraHeaders: extraHeaders
            )
        case .bearer(let token):
            return await execute(
                method: method,
                url: url,
                bodyData: bodyData,
                accessToken: token,
                extraHeaders: extraHeaders
            )
        case .session:
            guard let tokens = await authCoordinator.loadTokens() else {
                await authCoordinator.reportIfSignedOut()
                return .failure(APIError(code: .unauthorized, message: "Not signed in"))
            }
            let first: APIResult<Response> = await execute(
                method: method,
                url: url,
                bodyData: bodyData,
                accessToken: tokens.accessToken,
                extraHeaders: extraHeaders
            )
            if case .failure(let error) = first, error.code == .unauthorized {
                do {
                    let refreshed = try await authCoordinator.refresh(failedAccessToken: tokens.accessToken)
                    return await execute(
                        method: method,
                        url: url,
                        bodyData: bodyData,
                        accessToken: refreshed.accessToken,
                        extraHeaders: extraHeaders
                    )
                } catch let error as APIError {
                    return .failure(error)
                } catch let error as URLError where APIError.isOffline(error) {
                    return .offline
                } catch {
                    return .failure(APIError(code: .upstreamError, message: "Could not refresh the session"))
                }
            }
            return first
        }
    }

    private func execute<Response: Decodable & Sendable>(
        method: HTTPMethod,
        url: URL,
        bodyData: Data?,
        accessToken: String?,
        extraHeaders: [String: String]
    ) async -> APIResult<Response> {
        var request = URLRequest(url: url)
        request.httpMethod = method.rawValue
        request.setValue("application/json", forHTTPHeaderField: "Accept")
        if let bodyData {
            request.setValue("application/json", forHTTPHeaderField: "Content-Type")
            request.httpBody = bodyData
        }
        if let accessToken {
            request.setValue("Bearer \(accessToken)", forHTTPHeaderField: "Authorization")
        }
        for (name, value) in extraHeaders {
            request.setValue(value, forHTTPHeaderField: name)
        }
        do {
            let (data, response) = try await transport.data(for: request)
            let status = response.statusCode
            if (200..<300).contains(status) {
                if let empty = EmptyResponse() as? Response {
                    return .success(empty)
                }
                do {
                    return .success(try decoder.decode(Response.self, from: data))
                } catch {
                    return .failure(APIError(
                        code: .internalError,
                        message: "The server returned an unexpected response",
                        statusCode: status
                    ))
                }
            }
            if let body = try? decoder.decode(APIErrorBody.self, from: data) {
                return .failure(APIError(detail: body.error, statusCode: status))
            }
            return .failure(APIError(
                code: APIError.code(forStatus: status),
                message: "Request failed",
                statusCode: status
            ))
        } catch let error as URLError where APIError.isOffline(error) {
            return .offline
        } catch {
            return .failure(APIError(code: .upstreamError, message: "Could not reach Fuelstride"))
        }
    }

    /// Replays one queued outbox write through the authenticated session.
    func replay(method: String, path: String, bodyData: Data?) async -> APIResult<EmptyResponse> {
        guard let httpMethod = HTTPMethod(rawValue: method.uppercased()) else {
            return .failure(APIError(code: .validationError, message: "Unknown HTTP method"))
        }
        return await perform(httpMethod, path: path, bodyData: bodyData, auth: .session)
    }
}
