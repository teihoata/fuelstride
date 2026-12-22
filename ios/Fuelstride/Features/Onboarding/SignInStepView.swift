import FuelstrideDesign
import FuelstrideKit
import SwiftUI

/// Sign in: Google, an emailed 6-digit code, or both, as the server has switched on.
struct SignInStepView: View {
    @Bindable var model: SignInViewModel
    let canGoBack: Bool
    let onBack: () -> Void
    let onSignedIn: () -> Void

    @State private var authenticator = AppServices.webAuthenticator()

    private var google: GoogleSignInViewModel {
        model.google
    }

    private var options: SignInOptions? {
        if case .loaded(let options) = google.options { options } else { nil }
    }

    private var isBusy: Bool {
        model.isLoading || google.isBusy
    }

    var body: some View {
        OnboardingStepScaffold(
            step: .signIn,
            awaitingCode: model.isAwaitingCode,
            asksForEmail: options?.emailCode == true && options?.google == false,
            subtitle: subtitle,
            canGoBack: canGoBack,
            onBack: onBack
        ) {
            if model.isAwaitingCode {
                codeForm
            } else {
                waysIn
            }
        }
        .task { await google.loadOptions() }
    }

    /// Emailed codes are only mentioned when the server sends them.
    private var subtitle: String? {
        let emailCopy = "We'll email you a 6-digit code. No password to remember."
        if model.isAwaitingCode { return emailCopy }
        return switch (options?.google, options?.emailCode) {
        case (true, true): "Use your Google account, or we'll email you a 6-digit code."
        case (true, false): "Use your Google account. No password to remember."
        case (false, true): emailCopy
        default: nil
        }
    }

    @ViewBuilder
    private var waysIn: some View {
        switch google.options {
        case .loading:
            Skeleton(height: 55, shape: .full, label: "Checking how to sign in")
            Skeleton(height: 44, shape: .md, label: "Checking how to sign in")
                .accessibilityHidden(true)
        case .offline:
            Banner(
                "You're offline",
                message: "Connect to the internet to sign in.",
                kind: .warning,
                actionTitle: "Try again",
                action: reload
            )
        case .failed(let message):
            Banner(
                "Couldn't check how to sign in",
                message: message,
                kind: .error,
                actionTitle: "Try again",
                action: reload
            )
        case .loaded(let options):
            if options.google {
                googleSignIn
            }
            if options.google, options.emailCode {
                orDivider
            }
            if options.emailCode {
                emailForm(isSecondChoice: options.google)
            }
            if !options.google, !options.emailCode {
                Banner(
                    "Sign-in isn't set up",
                    message: "This server has no way to sign in switched on. Ask whoever runs it to set one up.",
                    kind: .warning,
                    actionTitle: "Check again",
                    action: reload
                )
            }
        }
    }

    @ViewBuilder
    private var googleSignIn: some View {
        if let problem = google.problem {
            problemBanner(problem)
        }
        GoogleSignInButton { signInWithGoogle() }
            .disabled(isBusy)
        if google.isBusy {
            OnboardingLoadingRow(message: google.phase == .completing ? "Signing you in" : "Opening Google")
        }
    }

    private func problemBanner(_ problem: GoogleSignInProblem) -> Banner {
        let kind: NoticeKind = problem == .cancelled ? .info : .error
        return switch problem {
        case .notAllowed:
            Banner(
                problem.title,
                message: problem.message,
                kind: kind,
                actionTitle: "Try another account"
            ) { signInWithGoogle(anotherAccount: true) }
        case .unavailable:
            Banner(problem.title, message: problem.message, kind: kind, actionTitle: "Check again", action: reload)
        default:
            Banner(problem.title, message: problem.message, kind: kind)
        }
    }

    private var orDivider: some View {
        HStack(spacing: GeneratedTokens.Spacing.md) {
            Divider()
            Text("or", role: .bodyMedium, colorRole: .onSurfaceVariant)
                .fixedSize()
            Divider()
        }
    }

    @ViewBuilder
    private func emailForm(isSecondChoice: Bool) -> some View {
        VStack(alignment: .leading, spacing: GeneratedTokens.Spacing.sm) {
            TextField(
                "Email",
                text: $model.email,
                prompt: "name@example.com",
                systemImage: .account
            )
            .textInputAutocapitalization(.never)
            .autocorrectionDisabled()
            .keyboardType(.emailAddress)
            .textContentType(.emailAddress)
            if let message = model.emailError {
                OnboardingFieldError(message: message)
            }
        }
        if let message = model.errorMessage {
            Banner("Couldn't send the code", message: message, kind: .error)
        }
        Button("Send code", variant: isSecondChoice ? .tonal : .filled, fillsWidth: true) {
            Task { @MainActor in await model.submitEmail() }
        }
        .disabled(isBusy)
        if model.isLoading {
            OnboardingLoadingRow(message: "Sending your code")
        }
    }

    @ViewBuilder
    private var codeForm: some View {
        VStack(alignment: .leading, spacing: GeneratedTokens.Spacing.sm) {
            Text(
                "We sent a 6-digit code to \(model.trimmedEmail).",
                role: .bodyMedium,
                colorRole: .onSurfaceVariant
            )
            TextField("6-digit code", text: $model.code, prompt: "123456")
                .keyboardType(.numberPad)
                .textContentType(.oneTimeCode)
            if let message = model.codeError {
                OnboardingFieldError(message: message)
            }
            if let status = model.statusMessage {
                Text(status, role: .bodySmall, colorRole: .primary)
            }
        }
        if let message = model.errorMessage {
            Banner("Couldn't verify the code", message: message, kind: .error)
        }
        Button("Verify and continue", variant: .filled, fillsWidth: true) {
            Task { @MainActor in
                if await model.verifyCode() {
                    onSignedIn()
                }
            }
        }
        .disabled(model.isLoading)
        if model.isLoading {
            OnboardingLoadingRow(message: "Checking your code")
        }
        Button("Resend code", variant: .text) {
            Task { @MainActor in await model.resendCode() }
        }
        .disabled(model.isLoading)
        Button("Use a different email", variant: .text) {
            model.editEmail()
        }
        .disabled(model.isLoading)
    }

    private func reload() {
        Task { @MainActor in await google.loadOptions(again: true) }
    }

    private func signInWithGoogle(anotherAccount: Bool = false) {
        Task { @MainActor in
            let signedIn = await google.signIn(anotherAccount: anotherAccount) { url, privateSession in
                await authenticator.authenticate(
                    url: url,
                    callbackScheme: GoogleSignInCallback.scheme,
                    privateSession: privateSession
                )
            }
            if signedIn {
                onSignedIn()
            }
        }
    }
}
