import FuelstrideDesign
import FuelstrideKit
import SwiftUI

/// The shared page for every onboarding screen: a full-bleed field leaning from dawn into the
/// step's energy, progress on glass, the question as a statement and the controls on a sheet.
struct OnboardingStepScaffold<Content: View>: View {
    private let step: OnboardingStep
    private let page: OnboardingPageCopy
    private let subtitle: String?
    private let canGoBack: Bool
    private let onBack: () -> Void
    private let offlineMessage: String?
    private let sheetAtBottom: Bool
    private let content: Content

    @Environment(\.scheme) private var scheme

    init(
        step: OnboardingStep,
        awaitingCode: Bool = false,
        asksForEmail: Bool = true,
        subtitle: String? = nil,
        canGoBack: Bool = false,
        onBack: @escaping () -> Void = {},
        offlineMessage: String? = nil,
        sheetAtBottom: Bool = false,
        @ViewBuilder content: () -> Content
    ) {
        self.offlineMessage = offlineMessage
        self.sheetAtBottom = sheetAtBottom
        self.step = step
        self.page = OnboardingPageCopy.page(
            for: step,
            awaitingCode: awaitingCode,
            asksForEmail: asksForEmail
        )
        self.subtitle = subtitle
        self.canGoBack = canGoBack
        self.onBack = onBack
        self.content = content()
    }

    private var energy: Energy {
        switch page.tone {
        case .dawn: .dawn
        case .stride: .stride
        case .dusk: .dusk
        case .fuel: .fuel
        }
    }

    var body: some View {
        GeometryReader { geometry in
            ScrollView {
                VStack(alignment: .leading, spacing: GeneratedTokens.Spacing.lg) {
                    if step != .welcome {
                        chrome
                            .accessibilitySortPriority(ReadingPart.navigation.priority)
                    }
                    // A short sheet drops to thumb reach and the field takes the rest.
                    if sheetAtBottom {
                        Spacer(minLength: 0)
                    }
                    headline
                    Spacer(minLength: 0)
                    sheet
                    if !sheetAtBottom {
                        Spacer(minLength: 0)
                    }
                }
                .padding(GeneratedTokens.Spacing.screenGutter)
                .frame(maxWidth: 560)
                .frame(maxWidth: .infinity, minHeight: geometry.size.height, alignment: .top)
                .accessibilityElement(children: .contain)
            }
            .scrollDismissesKeyboard(.interactively)
        }
        // Outside the reader, so a toast shortens the page instead of covering the bottom of it.
        .toast(offlineMessage)
        .background {
            EnergyField(.dawn, toward: energy, layout: .page)
                .ignoresSafeArea()
        }
        .energy(energy)
    }

    private var headline: some View {
        VStack(alignment: .leading, spacing: GeneratedTokens.Spacing.sm) {
            Text(page.eyebrow, role: .eyebrow)
                .accessibilityLabel(page.eyebrow)
                .accessibilitySortPriority(ReadingPart.eyebrow.priority)
            Statement(page.question)
                .accessibilitySortPriority(ReadingPart.headline.priority)
        }
        .frame(maxWidth: .infinity, alignment: .leading)
        .onFieldContent()
        .accessibilityElement(children: .contain)
    }

    private var sheet: some View {
        VStack(alignment: .leading, spacing: GeneratedTokens.Spacing.lg) {
            if let subtitle {
                Text(subtitle, role: .bodyLarge, colorRole: .onSurfaceVariant)
                    .fixedSize(horizontal: false, vertical: true)
            }
            content
        }
        .padding(GeneratedTokens.Spacing.cardPadding)
        .frame(maxWidth: .infinity, alignment: .leading)
        .background(scheme.color(.surface), in: ShapeScale.xl.roundedRectangle)
        .foregroundStyle(scheme.color(.onSurface))
        .accessibilityElement(children: .contain)
        .accessibilitySortPriority(ReadingPart.content.priority)
    }

    private var chrome: some View {
        GlassSurface(shape: .full) {
            HStack(spacing: GeneratedTokens.Spacing.sm) {
                if canGoBack {
                    Button("Back", variant: .text, action: onBack)
                }
                Spacer(minLength: 0)
                if let number = step.number {
                    ScallopProgress(
                        current: number,
                        total: OnboardingStep.numberedSteps.count,
                        label: "Onboarding progress"
                    )
                }
                Spacer(minLength: 0)
            }
            .padding(.horizontal, GeneratedTokens.Spacing.sm)
            .padding(.vertical, GeneratedTokens.Spacing.xs)
        }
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

    @Environment(\.scheme) private var scheme
    @Environment(\.energy) private var energy

    var body: some View {
        HStack(alignment: .center, spacing: GeneratedTokens.Spacing.md) {
            Icon(symbol, size: 18)
                .foregroundStyle(scheme.onContainerColor(energy))
                .frame(width: 40, height: 40)
                .background(scheme.containerColor(energy), in: ScallopShape())
            Text(text, role: .titleMedium)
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
