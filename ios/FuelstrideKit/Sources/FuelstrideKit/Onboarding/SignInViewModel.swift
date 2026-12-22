import Foundation
import Observation

/// The Welcome step's copy. It has no network work; it names what Fuelstride does.
@MainActor
@Observable
public final class WelcomeViewModel {
    public let points: [String]

    public init(points: [String] = WelcomeViewModel.defaultPoints) {
        self.points = points
    }

    public static let defaultPoints: [String] = [
        "Training plans built around your goal and the days you can train.",
        "Meals and groceries that match your plan, with New Zealand prices.",
        "A coach that works from your own data, only if you turn AI on."
    ]
}

/// Drives the Sign in step: email, one-time code, validation, loading and failures.
@MainActor
@Observable
public final class SignInViewModel {
    public enum Phase: Equatable, Sendable {
        case email
        case code
    }

    public var email: String {
        didSet { persistDraft() }
    }

    public var code = ""

    /// What the server offers, and the Google flow.
    public let google: GoogleSignInViewModel

    public private(set) var phase: Phase
    public private(set) var isLoading = false
    public private(set) var isSignedIn = false
    public private(set) var error: OnboardingError?
    public private(set) var emailError: String?
    public private(set) var codeError: String?
    public private(set) var statusMessage: String?

    @ObservationIgnored private let auth: any OnboardingAuthService
    @ObservationIgnored private let store: any OnboardingProgressStore
    @ObservationIgnored private let initialProgress: OnboardingProgress

    public init(
        auth: any OnboardingAuthService,
        store: any OnboardingProgressStore,
        initialProgress: OnboardingProgress = OnboardingProgress()
    ) {
        self.auth = auth
        self.store = store
        self.initialProgress = initialProgress
        self.google = GoogleSignInViewModel(auth: auth, store: store, initialProgress: initialProgress)
        self.email = initialProgress.signInEmail
        self.phase = initialProgress.signInCodeRequested ? .code : .email
        self.isSignedIn = initialProgress.signedInEmail != nil
    }

    /// The email without surrounding whitespace.
    public var trimmedEmail: String {
        email.trimmingCharacters(in: .whitespacesAndNewlines)
    }

    /// Whether the code form shows: a code was sent and the server still offers email.
    public var isAwaitingCode: Bool {
        guard phase == .code else { return false }
        if case .loaded(let options) = google.options { return options.emailCode }
        return true
    }

    /// The error text for a banner, if any.
    public var errorMessage: String? {
        error.map(Self.message)
    }

    /// Checks the email format the API expects.
    public static func isValidEmail(_ email: String) -> Bool {
        let trimmed = email.trimmingCharacters(in: .whitespacesAndNewlines)
        guard !trimmed.isEmpty, !trimmed.contains(where: \.isWhitespace) else { return false }
        let parts = trimmed.split(separator: "@", omittingEmptySubsequences: false)
        guard parts.count == 2 else { return false }
        let local = parts[0]
        let domain = parts[1]
        guard !local.isEmpty, !domain.isEmpty else { return false }
        guard domain.contains("."), !domain.hasPrefix("."), !domain.hasSuffix(".") else { return false }
        guard !domain.contains("..") else { return false }
        return true
    }

    /// The API requires exactly six digits.
    public static func isValidCode(_ code: String) -> Bool {
        let trimmed = code.trimmingCharacters(in: .whitespacesAndNewlines)
        let bytes = Array(trimmed.utf8)
        return bytes.count == 6 && bytes.allSatisfy { $0 >= 48 && $0 <= 57 }
    }

    /// Sends the one-time code to the entered email.
    public func submitEmail() async {
        guard !isLoading else { return }
        error = nil
        statusMessage = nil
        let trimmed = trimmedEmail
        guard Self.isValidEmail(trimmed) else {
            emailError = trimmed.isEmpty
                ? "Enter your email address."
                : "Enter a valid email, like name@example.com."
            return
        }
        emailError = nil
        isLoading = true
        defer { isLoading = false }
        let result = await auth.requestOtp(email: trimmed)
        switch result {
        case .success:
            email = trimmed
            code = ""
            phase = .code
            persistDraft()
        case .failure(let apiError):
            error = .api(apiError.code)
        case .offline:
            error = .offline
        }
    }

    /// Asks for a fresh code while on the code phase.
    public func resendCode() async {
        guard !isLoading else { return }
        let trimmed = trimmedEmail
        guard Self.isValidEmail(trimmed) else {
            emailError = trimmed.isEmpty
                ? "Enter your email address."
                : "Enter a valid email, like name@example.com."
            phase = .email
            return
        }
        error = nil
        statusMessage = nil
        isLoading = true
        defer { isLoading = false }
        let result = await auth.requestOtp(email: trimmed)
        switch result {
        case .success:
            statusMessage = "We sent a new code."
        case .failure(let apiError):
            error = .api(apiError.code)
        case .offline:
            error = .offline
        }
    }

    /// Verifies the code. Returns true when signed in and the flow can move on.
    public func verifyCode() async -> Bool {
        guard !isLoading else { return false }
        error = nil
        let trimmed = trimmedCode
        guard Self.isValidCode(trimmed) else {
            codeError = trimmed.isEmpty
                ? "Enter the 6-digit code from your email."
                : "The code is 6 digits."
            return false
        }
        codeError = nil
        let trimmedEmail = self.trimmedEmail
        guard Self.isValidEmail(trimmedEmail) else {
            phase = .email
            emailError = "Enter a valid email, like name@example.com."
            return false
        }
        isLoading = true
        defer { isLoading = false }
        let result = await auth.verifyOtp(email: trimmedEmail, code: trimmed)
        switch result {
        case .success:
            isSignedIn = true
            code = ""
            statusMessage = nil
            _ = persistOnboardingProgress(store: store, fallback: initialProgress) { progress in
                progress.signInEmail = trimmedEmail
                progress.signInCodeRequested = false
                progress.signedInEmail = trimmedEmail
                progress.currentStep = .aboutYou
            }
            return true
        case .failure(let apiError):
            error = .api(apiError.code)
            return false
        case .offline:
            error = .offline
            return false
        }
    }

    /// Resets the form for signing in again after the session expired.
    public func beginAgain() {
        guard !isLoading else { return }
        phase = .email
        code = ""
        isSignedIn = false
        error = nil
        codeError = nil
        statusMessage = nil
        google.reset()
        persistDraft()
    }

    /// Goes back to the email field to enter a different address.
    public func editEmail() {
        guard !isLoading else { return }
        phase = .email
        code = ""
        error = nil
        codeError = nil
        statusMessage = nil
        persistDraft()
    }

    private var trimmedCode: String {
        code.trimmingCharacters(in: .whitespacesAndNewlines)
    }

    private func persistDraft() {
        let savedEmail = trimmedEmail
        let requested = phase == .code
        _ = persistOnboardingProgress(store: store, fallback: initialProgress) { progress in
            progress.signInEmail = savedEmail
            progress.signInCodeRequested = requested
        }
    }

    private static func message(for error: OnboardingError) -> String {
        switch error {
        case .api(.unauthorized):
            "That code isn't right. Check it and try again."
        case .api(.featureUnavailable):
            "Sign-in by email isn't available right now. Try again later."
        default:
            error.message
        }
    }
}
