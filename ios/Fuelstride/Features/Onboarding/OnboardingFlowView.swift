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
                    onCompleted: { model.refreshFromStore() }
                )
            case .goal:
                GoalStepView(
                    model: model.goal,
                    canGoBack: model.canGoBack,
                    onBack: { model.goBack() },
                    onCompleted: { model.refreshFromStore() }
                )
            case .connectSources:
                ConnectSourcesStepView(
                    model: model.connectSources,
                    canGoBack: model.canGoBack,
                    onBack: { model.goBack() },
                    onContinue: { model.refreshFromStore() }
                )
            case .aiConsent:
                AIConsentStepView(
                    model: model.aiConsent,
                    canGoBack: model.canGoBack,
                    onBack: { model.goBack() },
                    onCompleted: { model.refreshFromStore() }
                )
            case .firstSync:
                FirstSyncStepView(model: model.firstSync) {
                    model.refreshFromStore()
                }
            case .firstPlan:
                FirstPlanStepView(model: model.firstPlan) {
                    model.finish()
                }
            }
        }
    }
}
