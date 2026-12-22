import FuelstrideKit
import SwiftUI

/// Shows the current onboarding step and routes each step's completion.
struct OnboardingFlowView: View {
    let model: OnboardingFlowModel

    var body: some View {
        Group {
            switch model.currentStep {
            case .welcome:
                WelcomeStepView(model: model.welcome) {
                    model.getStarted()
                }
            case .signIn:
                SignInStepView(
                    model: model.signIn,
                    canGoBack: model.canGoBack,
                    onBack: { model.goBack() },
                    onSignedIn: { model.refreshFromStore() }
                )
            case .aboutYou:
                AboutYouStepView(
                    model: model.aboutYou,
                    canGoBack: model.canGoBack,
                    onBack: { model.goBack() },
                    onCompleted: { model.refreshFromStore() },
                    onSignInAgain: signInAgain
                )
            case .goal:
                GoalStepView(
                    model: model.goal,
                    canGoBack: model.canGoBack,
                    onBack: { model.goBack() },
                    onCompleted: { model.refreshFromStore() },
                    onSignInAgain: signInAgain
                )
            case .connectSources:
                ConnectSourcesStepView(
                    model: model.connectSources,
                    canGoBack: model.canGoBack,
                    onBack: { model.goBack() },
                    onContinue: { model.refreshFromStore() },
                    onSignInAgain: signInAgain
                )
            case .aiConsent:
                AIConsentStepView(
                    model: model.aiConsent,
                    canGoBack: model.canGoBack,
                    onBack: { model.goBack() },
                    onCompleted: { model.refreshFromStore() },
                    onSignInAgain: signInAgain
                )
            case .aiKey:
                AIKeyStepView(
                    model: model.aiKey,
                    canGoBack: model.canGoBack,
                    onBack: { model.goBack() },
                    onContinue: { model.finishAIKeyStep() },
                    onSkip: { model.finishAIKeyStep() }
                )
            case .firstSync:
                FirstSyncStepView(
                    model: model.firstSync,
                    onCompleted: { model.refreshFromStore() },
                    onSignInAgain: signInAgain
                )
            case .firstPlan:
                FirstPlanStepView(
                    model: model.firstPlan,
                    onFinish: { model.finish() },
                    onSignInAgain: signInAgain
                )
            }
        }
    }

    private var signInAgain: () -> Void {
        {
            Task { @MainActor in await model.signInAgain() }
        }
    }
}
