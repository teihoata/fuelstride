import Foundation
import Observation

/// Shows `url` in a browser sheet and returns the callback link, or nil when the person closed it.
/// A private session has no saved Google account, so another one can be chosen.
public typealias GoogleSignInBrowser = @MainActor (_ url: URL, _ privateSession: Bool) async -> URL?

/// Which ways to sign in to offer, and the Google flow: start, browser, callback, complete.
@MainActor
@Observable
public final class GoogleSignInViewModel {
    public enum Options: Equatable, Sendable {
        case loading
        case offline
        case failed(String)
        case loaded(SignInOptions)
    }

    public enum Phase: Equatable, Sendable {
        case idle
        case starting
        case inBrowser
        case completing
    }

    public private(set) var options: Options = .loading
    public private(set) var phase: Phase = .idle
    public private(set) var problem: GoogleSignInProblem?

    @ObservationIgnored private let auth: any OnboardingAuthService
    @ObservationIgnored private let store: any OnboardingProgressStore
    @ObservationIgnored private let initialProgress: OnboardingProgress
    @ObservationIgnored private var isLoadingOptions = false
    /// Set once an account is refused, so the next browser sheet lets the person pick another.
    @ObservationIgnored private var wantsAnotherAccount = false

    public init(
        auth: any OnboardingAuthService,
        store: any OnboardingProgressStore,
        initialProgress: OnboardingProgress = OnboardingProgress()
    ) {
        self.auth = auth
        self.store = store
        self.initialProgress = initialProgress
    }

    public var isBusy: Bool {
        phase != .idle
    }

    /// Asks the server what is switched on. Once it has answered, only `again` asks once more.
    public func loadOptions(again: Bool = false) async {
        if case .loaded = options, !again { return }
        guard !isLoadingOptions else { return }
        isLoadingOptions = true
        defer { isLoadingOptions = false }
        options = .loading
        switch await auth.signInOptions() {
        case .success(let loaded):
            options = .loaded(loaded)
        case .failure(let error):
            options = .failed(OnboardingError.api(error.code).message)
        case .offline:
            options = .offline
        }
    }

    /// Runs one attempt. Returns true when signed in and the flow can move on.
    public func signIn(browser: GoogleSignInBrowser) async -> Bool {
        guard !isBusy else { return false }
        problem = nil
        phase = .starting
        defer { phase = .idle }

        let pkce = PKCE.generate()
        let ticket: GoogleSignInTicket
        switch await auth.beginGoogleSignIn(codeChallenge: pkce.challenge) {
        case .success(let value):
            ticket = value
        case .failure(let error):
            if error.code == .featureUnavailable {
                problem = .unavailable
                await refreshOptions()
            } else {
                problem = .api(error.code)
            }
            return false
        case .offline:
            problem = .offline
            return false
        }

        // The browser sheet only takes web addresses.
        guard let url = URL(string: ticket.authorizationUrl),
              ["https", "http"].contains(url.scheme?.lowercased())
        else {
            problem = .failed
            return false
        }

        phase = .inBrowser
        guard let link = await browser(url, wantsAnotherAccount) else { return false }
        // Only the answer to this attempt counts.
        guard let callback = GoogleSignInCallback(url: link), callback.state == ticket.state else {
            problem = .failed
            return false
        }
        switch callback.outcome {
        case .problem(let reason):
            // Cancelling at Google is the person's own choice, so nothing is said.
            problem = reason == .cancelled ? nil : reason
            wantsAnotherAccount = wantsAnotherAccount || reason == .notAllowed
            return false
        case .code(let code):
            return await complete(code: code, verifier: pkce.verifier)
        }
    }

    /// Forgets the last attempt, for signing in again.
    public func reset() {
        problem = nil
    }

    /// Catches up with a server that has changed what it offers, without clearing the page.
    private func refreshOptions() async {
        if case .success(let latest) = await auth.signInOptions() {
            options = .loaded(latest)
        }
    }

    private func complete(code: String, verifier: String) async -> Bool {
        phase = .completing
        switch await auth.finishGoogleSignIn(code: code, codeVerifier: verifier) {
        case .success(let response):
            wantsAnotherAccount = false
            _ = persistOnboardingProgress(store: store, fallback: initialProgress) { progress in
                progress.signInEmail = response.user.email
                progress.signInCodeRequested = false
                progress.signedInEmail = response.user.email
                progress.currentStep = .aboutYou
            }
            return true
        case .failure(let error):
            // 401: the code is wrong, used or older than two minutes.
            problem = error.code == .unauthorized ? .expired : .api(error.code)
            return false
        case .offline:
            problem = .offline
            return false
        }
    }
}
