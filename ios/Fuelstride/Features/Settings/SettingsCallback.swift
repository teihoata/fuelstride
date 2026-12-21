import Foundation
import FuelstrideKit

/// A provider connection waiting for its browser callback.
struct ProviderAuthorizationRequest: Equatable, Sendable {
    let provider: SourceId
    let authorizationURL: URL
    let state: String
}

/// What a valid callback URL asks Settings to do.
enum SettingsConnectionCallback: Equatable, Sendable {
    case authorization(provider: SourceId, code: String, state: String)
    case failure(provider: SourceId, error: String, state: String)
}

/// Why a callback URL cannot be used.
enum SettingsCallbackError: Error, Equatable, Sendable {
    case wrongURL
    case missingState
    case stateMismatch
    case missingCode

    var message: String {
        switch self {
        case .wrongURL:
            "That wasn't a Fuelstride connection link. Start connecting again."
        case .missingState:
            "The connection link was incomplete. Start connecting again."
        case .stateMismatch:
            "That connection link didn't match this session. Start connecting again."
        case .missingCode:
            "The service didn't send an authorization code. Try connecting again."
        }
    }
}

/// Parses the `fuelstride://connections/callback` deep link returned by ASWebAuthenticationSession.
enum SettingsCallbackParser {
    static let scheme = "fuelstride"
    static let host = "connections"
    static let path = "/callback"
    static let callbackURL = "fuelstride://connections/callback"

    static func parse(
        url: URL,
        pending: ProviderAuthorizationRequest
    ) -> Result<SettingsConnectionCallback, SettingsCallbackError> {
        guard let components = URLComponents(url: url, resolvingAgainstBaseURL: false) else {
            return .failure(.wrongURL)
        }
        guard components.scheme?.lowercased() == scheme,
              components.host?.lowercased() == host
        else {
            return .failure(.wrongURL)
        }
        var callbackPath = components.path.lowercased()
        while callbackPath.count > 1 && callbackPath.hasSuffix("/") {
            callbackPath.removeLast()
        }
        guard callbackPath == path else {
            return .failure(.wrongURL)
        }
        let items = components.queryItems ?? []
        let state = value(named: "state", in: items)
        guard let state, !state.isEmpty else {
            return .failure(.missingState)
        }
        guard state == pending.state else {
            return .failure(.stateMismatch)
        }
        if let error = value(named: "error", in: items), !error.isEmpty {
            return .success(.failure(provider: pending.provider, error: error, state: state))
        }
        guard let code = value(named: "code", in: items), !code.isEmpty else {
            return .failure(.missingCode)
        }
        return .success(.authorization(provider: pending.provider, code: code, state: state))
    }

    private static func value(named name: String, in items: [URLQueryItem]) -> String? {
        items.first { $0.name == name }?.value
    }
}
