import FuelstrideDesign
import FuelstrideKit
import SwiftUI

/// The shared header and surface for every onboarding screen.
struct OnboardingStepScaffold<Content: View>: View {
    private let step: OnboardingStep
    private let title: String
    private let subtitle: String?
    private let canGoBack: Bool
    private let onBack: () -> Void
    private let content: Content

    @Environment(\.scheme) private var scheme

    init(
        step: OnboardingStep,
        title: String,
        subtitle: String? = nil,
        canGoBack: Bool = false,
        onBack: @escaping () -> Void = {},
        @ViewBuilder content: () -> Content
    ) {
        self.step = step
        self.title = title
        self.subtitle = subtitle
        self.canGoBack = canGoBack
        self.onBack = onBack
        self.content = content()
    }

    var body: some View {
        Screen {
            if step != .welcome {
                chrome
            }
            VStack(alignment: .leading, spacing: GeneratedTokens.Spacing.sm) {
                Text(title, role: .headlineSmall)
                    .accessibilityAddTraits(.isHeader)
                if let subtitle {
                    Text(subtitle, role: .bodyMedium, colorRole: .onSurfaceVariant)
                }
            }
            VStack(alignment: .leading, spacing: GeneratedTokens.Spacing.lg) {
                content
            }
            .frame(maxWidth: .infinity, alignment: .leading)
        }
    }

    private var chrome: some View {
        VStack(alignment: .leading, spacing: GeneratedTokens.Spacing.xs) {
            HStack(spacing: GeneratedTokens.Spacing.sm) {
                if canGoBack {
                    Button("Back", variant: .text, action: onBack)
                }
                Spacer(minLength: 0)
                if let number = step.number {
                    Text(
                        "Step \(number) of \(OnboardingStep.numberedSteps.count)",
                        role: .labelMedium,
                        colorRole: .onSurfaceVariant
                    )
                }
            }
            ProgressView(value: step.progress)
                .progressViewStyle(.linear)
                .tint(scheme.color(.primary))
                .accessibilityLabel("Onboarding progress")
                .accessibilityValue(progressValue)
        }
    }

    private var progressValue: String {
        guard let number = step.number else { return "" }
        return "Step \(number) of \(OnboardingStep.numberedSteps.count)"
    }
}

/// A short inline validation message below a field.
struct OnboardingFieldError: View {
    let message: String

    var body: some View {
        Text(message, role: .bodySmall, colorRole: .error)
            .accessibilityLabel("Error: \(message)")
    }
}

/// A note explaining why a field helps or what a choice means.
struct OnboardingFieldNote: View {
    let message: String

    init(_ message: String) {
        self.message = message
    }

    var body: some View {
        Text(message, role: .bodySmall, colorRole: .onSurfaceVariant)
    }
}

/// A progress row with a plain label while a request is in flight.
struct OnboardingLoadingRow: View {
    let message: String

    @Environment(\.scheme) private var scheme

    var body: some View {
        HStack(spacing: GeneratedTokens.Spacing.sm) {
            ProgressView()
                .tint(scheme.color(.primary))
                .accessibilityHidden(true)
            Text(message, role: .bodyMedium, colorRole: .onSurfaceVariant)
        }
        .frame(minHeight: 44)
        .accessibilityElement(children: .combine)
        .accessibilityLabel(message)
    }
}

/// A row with an icon and one short point.
struct OnboardingPointRow: View {
    let symbol: FuelstrideSymbol
    let text: String

    var body: some View {
        HStack(alignment: .top, spacing: GeneratedTokens.Spacing.md) {
            Icon(symbol, size: 20, colorRole: .primary)
                .padding(.top, 2)
            Text(text, role: .bodyLarge)
                .frame(maxWidth: .infinity, alignment: .leading)
        }
        .accessibilityElement(children: .combine)
    }
}

/// A banner for a step failure, with a Sign in again recovery when the session expired.
struct OnboardingErrorBanner: View {
    private let title: String
    private let error: OnboardingError?
    private let retryTitle: String?
    private let onRetry: (() -> Void)?
    private let onSignInAgain: () -> Void

    init(
        _ title: String,
        error: OnboardingError?,
        retryTitle: String? = nil,
        onRetry: (() -> Void)? = nil,
        onSignInAgain: @escaping () -> Void = {}
    ) {
        self.title = title
        self.error = error
        self.retryTitle = retryTitle
        self.onRetry = onRetry
        self.onSignInAgain = onSignInAgain
    }

    @ViewBuilder
    var body: some View {
        if let error {
            if case .api(.unauthorized) = error {
                Banner(
                    "Your session has expired",
                    message: "Sign in again to keep going.",
                    kind: .error,
                    actionTitle: "Sign in again",
                    action: onSignInAgain
                )
            } else {
                Banner(
                    title,
                    message: error.message,
                    kind: .error,
                    actionTitle: retryTitle,
                    action: onRetry
                )
            }
        }
    }
}

/// A full-width primary action with an optional loading state underneath.
struct OnboardingPrimaryButton: View {
    let title: String
    let isLoading: Bool
    let action: () -> Void

    var body: some View {
        VStack(alignment: .leading, spacing: GeneratedTokens.Spacing.sm) {
            Button(title, variant: .filled, fillsWidth: true, action: action)
                .disabled(isLoading)
            if isLoading {
                OnboardingLoadingRow(message: "Working on it")
            }
        }
    }
}
