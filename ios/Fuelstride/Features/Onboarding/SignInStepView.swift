import FuelstrideDesign
import FuelstrideKit
import SwiftUI

/// Sign in: email, then a 6-digit one-time code.
struct SignInStepView: View {
    @Bindable var model: SignInViewModel
    let canGoBack: Bool
    let onBack: () -> Void
    let onSignedIn: () -> Void

    var body: some View {
        OnboardingStepScaffold(
            step: .signIn,
            awaitingCode: model.phase == .code,
            subtitle: "We'll email you a 6-digit code. No password to remember.",
            canGoBack: canGoBack,
            onBack: onBack
        ) {
            switch model.phase {
            case .email:
                emailForm
            case .code:
                codeForm
            }
        }
    }

    @ViewBuilder
    private var emailForm: some View {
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
        Button("Send code", variant: .filled, fillsWidth: true) {
            Task { @MainActor in await model.submitEmail() }
        }
        .disabled(model.isLoading)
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
}
