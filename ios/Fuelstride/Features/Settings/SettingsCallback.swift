import Foundation
import FuelstrideKit

/// A provider connection waiting for its browser callback.
struct ProviderAuthorizationRequest: Equatable, Sendable {
    let provider: SourceId
    let authorizationURL: URL
}

/// How the server says a connection ended. It has already finished the exchange with the provider.
enum SettingsConnectionStatus: String, Equatable, Sendable {
    case connected
    case error
}

/// Why a callback URL cannot be used.
enum SettingsCallbackError: Error, Equatable, Sendable {
    case wrongURL
    case wrongProvider
    case unknownStatus

    var message: String {
        switch self {
        case .wrongURL:
            "That wasn't a Fuelstride connection link. Start connecting again."
        case .wrongProvider:
            "That connection link was for a different service. Start connecting again."
        case .unknownStatus:
            "Couldn't tell whether the service connected. Try connecting again."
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
    ) -> Result<SettingsConnectionStatus, SettingsCallbackError> {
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
        guard value(named: "provider", in: items) == pending.provider.rawValue else {
            return .failure(.wrongProvider)
        }
        guard let status = value(named: "status", in: items).flatMap(SettingsConnectionStatus.init(rawValue:)) else {
            return .failure(.unknownStatus)
        }
        return .success(status)
    }

    private static func value(named name: String, in items: [URLQueryItem]) -> String? {
        items.first { $0.name == name }?.value
    }
}
