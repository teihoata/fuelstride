import Foundation
import Observation

/// Owns the onboarding flow's step, progress and one view model per screen.
@MainActor
@Observable
public final class OnboardingFlowModel {
    public private(set) var currentStep: OnboardingStep
    public private(set) var progress: OnboardingProgress

    public let welcome: WelcomeViewModel
    public let signIn: SignInViewModel
    public let aboutYou: AboutYouViewModel
    public let goal: GoalViewModel
    public let connectSources: ConnectSourcesViewModel
    public let aiConsent: AIConsentViewModel
    public let aiKey: AiKeySettingsViewModel
    public let firstSync: FirstSyncViewModel
    public let firstPlan: FirstPlanViewModel

    @ObservationIgnored private let store: any OnboardingProgressStore
    @ObservationIgnored private let auth: any OnboardingAuthService
    @ObservationIgnored private let onFinish: @MainActor () -> Void

    public init(
        services: OnboardingServices,
        healthSource: any HealthSource,
        syncRunner: any OnboardingFirstSyncRunning,
        store: any OnboardingProgressStore,
        onFinish: @escaping @MainActor () -> Void,
        now: @escaping @Sendable () -> Date = { Date() }
    ) {
        let loaded = store.load() ?? OnboardingProgress()
        self.store = store
        self.auth = services.auth
        self.onFinish = onFinish
        self.progress = loaded
        self.currentStep = loaded.currentStep
        self.welcome = WelcomeViewModel()
        self.signIn = SignInViewModel(
            auth: services.auth,
            store: store,
            initialProgress: loaded
        )
        self.aboutYou = AboutYouViewModel(
            account: services.account,
            store: store,
            initialProgress: loaded,
            now: now
        )
        self.goal = GoalViewModel(
            goals: services.goals,
            store: store,
            initialProgress: loaded,
            now: now
        )
        self.connectSources = ConnectSourcesViewModel(
            connections: services.connections,
            health: healthSource,
            store: store,
            initialProgress: loaded
        )
        self.aiConsent = AIConsentViewModel(
            account: services.account,
            store: store,
            initialProgress: loaded
        )
        self.aiKey = AiKeySettingsViewModel(service: services.aiKeys)
        self.firstSync = FirstSyncViewModel(
            runner: syncRunner,
            store: store,
            initialProgress: loaded
        )
        self.firstPlan = FirstPlanViewModel(
            goals: services.goals,
            store: store,
            initialProgress: loaded
        )
        store.save(loaded)
    }

    /// Whether the header shows a Back button.
    public var canGoBack: Bool {
        switch currentStep {
        case .signIn, .aboutYou, .goal, .connectSources, .aiConsent, .aiKey:
            true
        default:
            false
        }
    }

    /// Resumes the flow, skipping Sign in when the Keychain already has a session.
    public func start() async {
        refreshFromStore()
        guard currentStep == .signIn else { return }
        guard await auth.hasSession() else { return }
        updateProgress { progress in
            progress.signInCodeRequested = false
            progress.signedInEmail = progress.signedInEmail ?? progress.signInEmail
            progress.currentStep = .aboutYou
        }
    }

    /// Leaves the Welcome screen for Sign in.
    public func getStarted() {
        guard currentStep == .welcome else { return }
        updateProgress { progress in
            progress.currentStep = .signIn
        }
    }

    /// Goes back one step, skipping Sign in once the person is signed in.
    public func goBack() {
        guard canGoBack else { return }
        let signedIn = progress.signedInEmail != nil
        var target = currentStep.previous
        if signedIn, target == .signIn {
            target = target?.previous
        }
        guard let target else { return }
        updateProgress { progress in
            progress.currentStep = target
        }
    }

    /// Leaves the optional AI key step and moves on to the first sync check.
    public func finishAIKeyStep() {
        guard currentStep == .aiKey else { return }
        updateProgress { progress in
            progress.currentStep = .firstSync
        }
    }

    /// Clears an expired session and returns to Sign in so the person can recover.
    public func signInAgain() async {
        await auth.clearSession()
        updateProgress { progress in
            progress.signedInEmail = nil
            progress.signInCodeRequested = false
            progress.currentStep = .signIn
        }
        signIn.beginAgain()
    }

    /// Picks up the step and progress a step view model saved.
    public func refreshFromStore() {
        guard let saved = store.load() else { return }
        progress = saved
        currentStep = saved.currentStep
    }

    /// Finishes onboarding after the first-plan offer. Requires a plan outcome.
    public func finish() {
        let latest = store.load() ?? progress
        guard currentStep == .firstPlan,
              latest.currentStep == .firstPlan,
              latest.firstPlan != nil
        else {
            return
        }
        onFinish()
        store.clear()
        progress = OnboardingProgress()
        currentStep = .welcome
    }

    private func updateProgress(_ mutate: (inout OnboardingProgress) -> Void) {
        var latest = store.load() ?? progress
        mutate(&latest)
        store.save(latest)
        progress = latest
        currentStep = latest.currentStep
    }
}
