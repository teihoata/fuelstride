import AuthenticationServices
import Foundation
import UIKit

/// Opens a sign-in page in ASWebAuthenticationSession and returns the callback URL.
/// A private session has no saved sign-ins, so the person can choose another account.
@MainActor
protocol WebAuthenticating {
    func authenticate(url: URL, callbackScheme: String, privateSession: Bool) async -> URL?
}

extension WebAuthenticating {
    func authenticate(url: URL, callbackScheme: String) async -> URL? {
        await authenticate(url: url, callbackScheme: callbackScheme, privateSession: false)
    }
}

/// The system browser session, for provider OAuth and Google sign-in.
@MainActor
final class WebAuthenticator: NSObject, WebAuthenticating,
    ASWebAuthenticationPresentationContextProviding {
    private var session: ASWebAuthenticationSession?

    func authenticate(url: URL, callbackScheme: String, privateSession: Bool) async -> URL? {
        session?.cancel()
        return await withCheckedContinuation { continuation in
            let session = ASWebAuthenticationSession(
                url: url,
                callbackURLScheme: callbackScheme
            ) { [weak self] callbackURL, _ in
                Task { @MainActor in
                    self?.session = nil
                    continuation.resume(returning: callbackURL)
                }
            }
            session.presentationContextProvider = self
            session.prefersEphemeralWebBrowserSession = privateSession
            self.session = session
            if !session.start() {
                self.session = nil
                continuation.resume(returning: nil)
            }
        }
    }

    nonisolated func presentationAnchor(for session: ASWebAuthenticationSession) -> ASPresentationAnchor {
        MainActor.assumeIsolated {
            Self.activeWindow()
        }
    }

    @MainActor
    private static func activeWindow() -> ASPresentationAnchor {
        let scenes = UIApplication.shared.connectedScenes.compactMap { $0 as? UIWindowScene }
        let windows = scenes.flatMap(\.windows)
        if let key = windows.first(where: \.isKeyWindow) {
            return key
        }
        if let first = windows.first {
            return first
        }
        return ASPresentationAnchor(frame: .zero)
    }
}
