import Foundation

#if canImport(CryptoKit)
import CryptoKit
#else
import Crypto
#endif

/// Which ways to sign in the server has switched on.
public struct SignInOptions: Equatable, Sendable {
    public let google: Bool
    public let emailCode: Bool

    public init(google: Bool, emailCode: Bool) {
        self.google = google
        self.emailCode = emailCode
    }
}

/// Where to send the person, and the `state` their way back must carry.
public struct GoogleSignInTicket: Equatable, Sendable {
    public let authorizationUrl: String
    public let state: String

    public init(authorizationUrl: String, state: String) {
        self.authorizationUrl = authorizationUrl
        self.state = state
    }
}

/// The secret one sign-in attempt keeps in memory, so a stolen callback code is useless.
public struct PKCE: Equatable, Sendable {
    public let verifier: String
    public let challenge: String

    public init(verifier: String) {
        self.verifier = verifier
        self.challenge = Self.base64URL(Data(SHA256.hash(data: Data(verifier.utf8))))
    }

    /// A new verifier from 32 random bytes. The system generator is cryptographically secure.
    public static func generate() -> PKCE {
        var generator = SystemRandomNumberGenerator()
        let bytes = (0..<32).map { _ in UInt8.random(in: .min ... .max, using: &generator) }
        return PKCE(verifier: base64URL(Data(bytes)))
    }

    static func base64URL(_ data: Data) -> String {
        data.base64EncodedString()
            .replacingOccurrences(of: "+", with: "-")
            .replacingOccurrences(of: "/", with: "_")
            .replacingOccurrences(of: "=", with: "")
    }
}

/// Why a Google sign-in did not finish.
public enum GoogleSignInProblem: Equatable, Sendable {
    case cancelled
    case notAllowed
    case expired
    case failed
    case unavailable
    case offline
    case api(APIErrorCode)

    public var title: String {
        switch self {
        case .notAllowed: "That account isn't allowed"
        case .unavailable: "Google sign-in is off"
        case .offline: "You're offline"
        default: "Couldn't sign in with Google"
        }
    }

    public var message: String {
        switch self {
        case .cancelled:
            "Google sign-in was cancelled before it finished."
        case .notAllowed:
            "This Google account isn't allowed on this server."
        case .expired:
            "That sign-in took too long or was already used. Try again."
        case .failed:
            "Google sign-in didn't finish. Try again."
        case .unavailable:
            "This server has Google sign-in switched off."
        case .offline:
            "Connect to the internet and try again."
        case .api(let code):
            OnboardingError.api(code).message
        }
    }
}

/// The `fuelstride://auth/callback` link the server sends the person back with.
public struct GoogleSignInCallback: Equatable, Sendable {
    public enum Outcome: Equatable, Sendable {
        case code(String)
        case problem(GoogleSignInProblem)
    }

    public static let scheme = "fuelstride"

    public let outcome: Outcome
    /// Absent when the server could not recognise it.
    public let state: String?

    /// Nil when the URL is not this callback or says neither way.
    public init?(url: URL) {
        guard let components = URLComponents(url: url, resolvingAgainstBaseURL: false),
              components.scheme?.lowercased() == Self.scheme,
              components.host == "auth",
              components.path == "/callback"
        else {
            return nil
        }
        let items = components.queryItems ?? []
        func value(_ name: String) -> String? {
            items.first { $0.name == name }?.value.flatMap { $0.isEmpty ? nil : $0 }
        }
        if let error = value("error") {
            outcome = switch error {
            case "cancelled": .problem(.cancelled)
            case "not_allowed": .problem(.notAllowed)
            case "expired": .problem(.expired)
            default: .problem(.failed)
            }
        } else if let code = value("code") {
            outcome = .code(code)
        } else {
            return nil
        }
        state = value("state")
    }
}
