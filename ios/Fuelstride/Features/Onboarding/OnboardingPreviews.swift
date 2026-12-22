#if DEBUG
import FuelstrideKit
import SwiftUI

@MainActor
struct WelcomeScreenPreview: View {
    let mode: PreviewMode

    var body: some View {
        OnboardingPreviewHost(mode) {
            WelcomeStepView(model: WelcomeViewModel()) {}
        }
    }
}

@MainActor
struct SignInScreenPreview: View {
    let mode: PreviewMode
    private let model = OnboardingPreviewFactory.signIn()

    var body: some View {
        OnboardingPreviewHost(mode) {
            SignInStepView(model: model, canGoBack: true, onBack: {}, onSignedIn: {})
        }
    }
}

@MainActor
struct AboutYouScreenPreview: View {
    let mode: PreviewMode
    private let model = OnboardingPreviewFactory.aboutYou()

    var body: some View {
        OnboardingPreviewHost(mode) {
            AboutYouStepView(model: model, canGoBack: true, onBack: {}, onCompleted: {}, onSignInAgain: {})
        }
    }
}

@MainActor
struct GoalScreenPreview: View {
    let mode: PreviewMode
    private let model = OnboardingPreviewFactory.goal()

    var body: some View {
        OnboardingPreviewHost(mode) {
            GoalStepView(model: model, canGoBack: true, onBack: {}, onCompleted: {}, onSignInAgain: {})
        }
    }
}

@MainActor
struct ConnectSourcesScreenPreview: View {
    let mode: PreviewMode
    private let model = OnboardingPreviewFactory.connectSources()

    var body: some View {
        OnboardingPreviewHost(mode) {
            ConnectSourcesStepView(model: model, canGoBack: true, onBack: {}, onContinue: {}, onSignInAgain: {})
        }
    }
}

@MainActor
struct AIConsentScreenPreview: View {
    let mode: PreviewMode
    private let model = OnboardingPreviewFactory.aiConsent()

    var body: some View {
        OnboardingPreviewHost(mode) {
            AIConsentStepView(model: model, canGoBack: true, onBack: {}, onCompleted: {}, onSignInAgain: {})
        }
    }
}

@MainActor
struct AIKeyStepScreenPreview: View {
    let mode: PreviewMode
    private let model: AiKeySettingsViewModel

    init(mode: PreviewMode, state: AiKeyLoadState = .loaded(.none)) {
        self.mode = mode
        self.model = OnboardingPreviewFactory.aiKey(state)
    }

    var body: some View {
        OnboardingPreviewHost(mode) {
            AIKeyStepView(model: model, canGoBack: true, onBack: {}, onContinue: {}, onSkip: {})
        }
    }
}

@MainActor
struct FirstSyncScreenPreview: View {
    let mode: PreviewMode
    private let model = OnboardingPreviewFactory.firstSync()

    var body: some View {
        OnboardingPreviewHost(mode) {
            FirstSyncStepView(model: model, onCompleted: {}, onSignInAgain: {})
        }
    }
}

@MainActor
struct FirstPlanScreenPreview: View {
    let mode: PreviewMode
    private let model = OnboardingPreviewFactory.firstPlan()

    var body: some View {
        OnboardingPreviewHost(mode) {
            FirstPlanStepView(model: model, onFinish: {}, onSignInAgain: {})
        }
    }
}

#Preview("Welcome · Light") { WelcomeScreenPreview(mode: .light) }
#Preview("Welcome · Dark") { WelcomeScreenPreview(mode: .dark) }

#Preview("Sign in · Light") { SignInScreenPreview(mode: .light) }
#Preview("Sign in · Dark") { SignInScreenPreview(mode: .dark) }

#Preview("About you · Light") { AboutYouScreenPreview(mode: .light) }
#Preview("About you · Dark") { AboutYouScreenPreview(mode: .dark) }

#Preview("Goal · Light") { GoalScreenPreview(mode: .light) }
#Preview("Goal · Dark") { GoalScreenPreview(mode: .dark) }

#Preview("Connect sources · Light") { ConnectSourcesScreenPreview(mode: .light) }
#Preview("Connect sources · Dark") { ConnectSourcesScreenPreview(mode: .dark) }

#Preview("AI consent · Light") { AIConsentScreenPreview(mode: .light) }
#Preview("AI consent · Dark") { AIConsentScreenPreview(mode: .dark) }

#Preview("Your AI key · Light") { AIKeyStepScreenPreview(mode: .light) }
#Preview("Your AI key · Dark") { AIKeyStepScreenPreview(mode: .dark) }
#Preview("Your AI key · Largest text") { AIKeyStepScreenPreview(mode: .largestText) }

#Preview("First sync · Light") { FirstSyncScreenPreview(mode: .light) }
#Preview("First sync · Dark") { FirstSyncScreenPreview(mode: .dark) }

#Preview("First plan · Light") { FirstPlanScreenPreview(mode: .light) }
#Preview("First plan · Dark") { FirstPlanScreenPreview(mode: .dark) }
#endif
