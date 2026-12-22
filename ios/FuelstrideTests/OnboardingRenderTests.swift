import FuelstrideKit
import SwiftUI
import Testing
import UIKit
@testable import Fuelstride

/// One onboarding page or state, rendered in every mode.
enum OnboardingRenderScreen: String, CaseIterable, Sendable {
    case welcome
    case signIn
    case aboutYou
    case goal
    case connectSources
    case connectLoading
    case connectEmpty
    case connectOffline
    case connectError
    case connectHealthNotAllowed
    case aiConsent
    case firstSync
    case firstPlan
    case aiKey
    case signInError
    case signInOffline
    case aboutYouOffline
    case goalError
    case consentOffline
    case firstSyncLoading
    case firstSyncError
    case firstSyncOffline
    case firstPlanError
    case signInLoading
    case signInMethodsOffline
    case signInMethodsError
    case signInGoogleOnly
    case signInEmailOnly
    case signInNotSetUp
    case signInGoogleBusy
    case signInCancelled
    case signInNotAllowed
    case signInExpired
    case signInFailed
    case signInGoogleOffline
    case signInGoogleOnlyOffline

    @MainActor
    // swiftlint:disable:next cyclomatic_complexity
    func view(_ mode: PreviewMode) async -> AnyView {
        switch self {
        case .welcome: AnyView(WelcomeScreenPreview(mode: mode))
        case .signIn: AnyView(SignInScreenPreview(mode: mode))
        case .aboutYou: AnyView(AboutYouScreenPreview(mode: mode))
        case .goal: AnyView(GoalScreenPreview(mode: mode))
        case .connectSources: connect(.content, mode)
        case .connectLoading: connect(.loading, mode)
        case .connectEmpty: connect(.empty, mode)
        case .connectOffline: connect(.offline, mode)
        case .connectError: connect(.error, mode)
        case .connectHealthNotAllowed: await healthNotAllowed(mode)
        case .aiConsent: AnyView(AIConsentScreenPreview(mode: mode))
        case .firstSync: AnyView(FirstSyncScreenPreview(mode: mode))
        case .firstPlan: AnyView(FirstPlanScreenPreview(mode: mode))
        case .aiKey: AnyView(AIKeyStepScreenPreview(mode: mode))
        case .signInError: await signIn(isOffline: false, mode)
        case .signInOffline: await signIn(isOffline: true, mode)
        case .aboutYouOffline: await aboutYou(mode)
        case .goalError: await goal(mode)
        case .consentOffline: await consent(mode)
        case .firstSyncLoading: firstSync(.running, mode)
        case .firstSyncError: firstSync(.error, mode)
        case .firstSyncOffline: firstSync(.offline, mode)
        case .firstPlanError: await firstPlan(mode)
        case .signInLoading: await signIn(options: .loading, mode)
        case .signInMethodsOffline: await signIn(options: .offline, mode)
        case .signInMethodsError: await signIn(options: .error, mode)
        case .signInGoogleOnly: await signIn(options: .loaded(google: true, emailCode: false), mode)
        case .signInEmailOnly: await signIn(options: .loaded(google: false, emailCode: true), mode)
        case .signInNotSetUp: await signIn(options: .loaded(google: false, emailCode: false), mode)
        case .signInGoogleBusy: await google(answer: nil, mode)
        case .signInCancelled: await google(answer: "error=cancelled", mode)
        case .signInNotAllowed: await google(answer: "error=not_allowed", mode)
        case .signInExpired: await google(answer: "error=expired", mode)
        case .signInFailed: await google(answer: "error=failed", mode)
        case .signInGoogleOffline: await google(answer: "", isOffline: true, mode)
        case .signInGoogleOnlyOffline: await google(answer: "", isOffline: true, emailCode: false, mode)
        }
    }

    @MainActor
    private func signIn(isOffline: Bool, _ mode: PreviewMode) async -> AnyView {
        let model = OnboardingPreviewFactory.signIn(isOffline: isOffline)
        model.email = "alex.tane@example.test"
        await model.submitEmail()
        return AnyView(OnboardingPreviewHost(mode) {
            SignInStepView(model: model, canGoBack: true, onBack: {}, onSignedIn: {})
        })
    }

    @MainActor
    private func signIn(options: OnboardingPreviewAuthService.Options, _ mode: PreviewMode) async -> AnyView {
        let model = OnboardingPreviewFactory.signIn(options: options)
        // The loading state never answers; the view's own task leaves it showing.
        if case .loading = options {} else {
            await model.google.loadOptions()
        }
        return signInPage(model, mode)
    }

    /// The page after one Google attempt the browser answered with `answer`; nil leaves it open.
    @MainActor
    private func google(
        answer: String?,
        isOffline: Bool = false,
        emailCode: Bool = true,
        _ mode: PreviewMode
    ) async -> AnyView {
        let model = OnboardingPreviewFactory.signIn(
            isOffline: isOffline,
            options: .loaded(google: true, emailCode: emailCode)
        )
        await model.google.loadOptions()
        let attempt = Task { @MainActor in
            _ = await model.google.signIn { _, _ in
                guard let answer else {
                    try? await Task.sleep(for: .seconds(600))
                    return nil
                }
                return URL(string: "fuelstride://auth/callback?\(answer)&state=preview")
            }
        }
        if answer == nil {
            await Task.yield()
        } else {
            await attempt.value
        }
        return signInPage(model, mode)
    }

    @MainActor
    private func signInPage(_ model: SignInViewModel, _ mode: PreviewMode) -> AnyView {
        AnyView(OnboardingPreviewHost(mode) {
            SignInStepView(model: model, canGoBack: true, onBack: {}, onSignedIn: {})
        })
    }

    @MainActor
    private func aboutYou(_ mode: PreviewMode) async -> AnyView {
        let model = OnboardingPreviewFactory.aboutYou(isOffline: true)
        model.birthYear = "1990"
        _ = await model.submit()
        return AnyView(OnboardingPreviewHost(mode) {
            AboutYouStepView(model: model, canGoBack: true, onBack: {}, onCompleted: {}, onSignInAgain: {})
        })
    }

    @MainActor
    private func goal(_ mode: PreviewMode) async -> AnyView {
        let model = OnboardingPreviewFactory.goal()
        _ = await model.submit()
        return AnyView(OnboardingPreviewHost(mode) {
            GoalStepView(model: model, canGoBack: true, onBack: {}, onCompleted: {}, onSignInAgain: {})
        })
    }

    @MainActor
    private func consent(_ mode: PreviewMode) async -> AnyView {
        let model = OnboardingPreviewFactory.aiConsent(isOffline: true)
        _ = await model.allowAI()
        return AnyView(OnboardingPreviewHost(mode) {
            AIConsentStepView(model: model, canGoBack: true, onBack: {}, onCompleted: {}, onSignInAgain: {})
        })
    }

    @MainActor
    private func firstSync(_ outcome: OnboardingPreviewSyncRunner.Outcome, _ mode: PreviewMode) -> AnyView {
        let model = OnboardingPreviewFactory.firstSync(outcome)
        return AnyView(OnboardingPreviewHost(mode) {
            FirstSyncStepView(model: model, onCompleted: {}, onSignInAgain: {})
        })
    }

    @MainActor
    private func firstPlan(_ mode: PreviewMode) async -> AnyView {
        let model = OnboardingPreviewFactory.firstPlan()
        _ = await model.generate()
        return AnyView(OnboardingPreviewHost(mode) {
            FirstPlanStepView(model: model, onFinish: {}, onSignInAgain: {})
        })
    }

    @MainActor
    private func healthNotAllowed(_ mode: PreviewMode) async -> AnyView {
        let model = ConnectSourcesViewModel(
            connections: OnboardingPreviewConnectionsService(answer: .empty),
            health: NotAllowedHealthSource(),
            store: InMemoryOnboardingProgressStore()
        )
        await model.requestHealthAccess()
        return AnyView(OnboardingPreviewHost(mode) {
            ConnectSourcesStepView(model: model, canGoBack: true, onBack: {}, onContinue: {}, onSignInAgain: {})
        })
    }

    @MainActor
    private func connect(_ answer: OnboardingPreviewConnectionsService.Answer, _ mode: PreviewMode) -> AnyView {
        let model = OnboardingPreviewFactory.connectSources(answer)
        return AnyView(OnboardingPreviewHost(mode) {
            ConnectSourcesStepView(model: model, canGoBack: true, onBack: {}, onContinue: {}, onSignInAgain: {})
        })
    }
}

private struct NotAllowedHealthSource: HealthSource {
    func requestAuthorization() async throws -> HealthPermissionStatus {
        throw HealthSourceError.notAllowedForApp
    }
}

@MainActor
@Suite(.serialized) struct OnboardingRenderTests {
    @Test func theGoogleButtonsFontAndLogoAreInTheApp() {
        #expect(UIFont(name: GoogleSignInButton.fontName, size: 14) != nil)
        #expect(UIImage(named: "GoogleGOnWhite") != nil)
        #expect(UIImage(named: "GoogleGOnInk") != nil)
    }

    /// Offered too little height, a banner still takes what its words need.
    @Test func bannersShowTheirWholeTextAtTheLargestSize() {
        let banner = OnboardingPreviewHost(.largestText) {
            Banner(GoogleSignInProblem.failed.message, message: GoogleSignInProblem.expired.message, kind: .error)
        }
        let host = UIHostingController(rootView: banner)
        let whole = host.sizeThatFits(in: CGSize(width: 300, height: 10_000)).height
        #expect(host.sizeThatFits(in: CGSize(width: 300, height: 100)).height == whole)
    }

    @Test(arguments: OnboardingRenderScreen.allCases, PreviewMode.allCases)
    func rendersEveryOnboardingPage(screen: OnboardingRenderScreen, mode: PreviewMode) async throws {
        let view = await screen.view(mode)
        let image = try await ScreenSnapshot.write(view, name: "onboarding-\(screen.rawValue)", mode: mode)
        #expect(ScreenSnapshot.hasVisibleContent(image), "Expected \(screen.rawValue) to render")
    }
}
