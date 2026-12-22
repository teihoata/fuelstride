import Foundation
import Testing
@testable import FuelstrideKit

@MainActor
final class FinishRecorder {
    var count = 0

    var isEmpty: Bool {
        count < 1
    }
}

@MainActor
@Suite struct OnboardingFlowModelTests {
    private func makeFlow(
        store: InMemoryOnboardingProgressStore,
        auth: StubAuthService = StubAuthService(),
        account: StubAccountService = StubAccountService(),
        goals: StubGoalService = StubGoalService(),
        connections: StubConnectionsService = StubConnectionsService(),
        aiKeys: StubAiKeyServiceForOnboarding = StubAiKeyServiceForOnboarding(),
        health: StubHealthSource = StubHealthSource(),
        runner: StubFirstSyncRunner = StubFirstSyncRunner(),
        recorder: FinishRecorder = FinishRecorder()
    ) -> OnboardingFlowModel {
        let services = OnboardingServices(
            auth: auth,
            account: account,
            goals: goals,
            connections: connections,
            aiKeys: aiKeys
        )
        return OnboardingFlowModel(
            services: services,
            healthSource: health,
            syncRunner: runner,
            store: store,
            onFinish: { recorder.count += 1 },
            now: { testNow() }
        )
    }

    @Test func welcomeMovesToSignInAndBack() throws {
        let store = InMemoryOnboardingProgressStore()
        let flow = makeFlow(store: store)
        #expect(flow.currentStep == .welcome)
        #expect(!flow.canGoBack)
        #expect(flow.welcome.points.count == 3)
        flow.getStarted()
        #expect(flow.currentStep == .signIn)
        #expect(flow.canGoBack)
        #expect(store.load()?.currentStep == .signIn)
        flow.goBack()
        #expect(flow.currentStep == .welcome)
        #expect(store.load()?.currentStep == .welcome)
    }

    @Test func startSkipsSignInWhenTheKeychainAlreadyHasASession() async throws {
        let progress = OnboardingProgress(currentStep: .signIn, signInEmail: "alex.tane@example.test")
        let store = InMemoryOnboardingProgressStore(progress: progress)
        let auth = StubAuthService(hasSessionResult: true)
        let flow = makeFlow(store: store, auth: auth)
        await flow.start()
        #expect(flow.currentStep == .aboutYou)
        #expect(flow.progress.signedInEmail == "alex.tane@example.test")
        #expect(flow.progress.signInCodeRequested == false)
        #expect(store.load()?.currentStep == .aboutYou)
    }

    @Test func startWithoutASessionStaysOnSignInAndResumesOtherSteps() async throws {
        let signIn = OnboardingProgress(currentStep: .signIn)
        let flow = makeFlow(store: InMemoryOnboardingProgressStore(progress: signIn))
        await flow.start()
        #expect(flow.currentStep == .signIn)

        let goal = OnboardingProgress(currentStep: .goal, goal: GoalDraft(title: "Saved goal"))
        let resumed = makeFlow(store: InMemoryOnboardingProgressStore(progress: goal))
        await resumed.start()
        #expect(resumed.currentStep == .goal)
        #expect(resumed.goal.title == "Saved goal")
    }

    @Test func aiKeyStepSitsAfterConsentIsSkippableAndGoesBack() throws {
        let progress = OnboardingProgress(
            currentStep: .aiKey,
            signedInEmail: "alex.tane@example.test"
        )
        let store = InMemoryOnboardingProgressStore(progress: progress)
        let flow = makeFlow(store: store)
        #expect(flow.currentStep == .aiKey)
        #expect(flow.canGoBack)
        #expect(flow.aiKey.loadState == .loading)

        flow.goBack()
        #expect(flow.currentStep == .aiConsent)
        #expect(store.load()?.currentStep == .aiConsent)

        var later = try #require(store.load())
        later.currentStep = .aiKey
        store.save(later)
        flow.refreshFromStore()
        flow.finishAIKeyStep()
        #expect(flow.currentStep == .firstSync)
        #expect(store.load()?.currentStep == .firstSync)
    }

    @Test func goingBackSkipsSignInOnceSignedIn() throws {
        let progress = OnboardingProgress(
            currentStep: .aboutYou,
            signedInEmail: "alex.tane@example.test"
        )
        let store = InMemoryOnboardingProgressStore(progress: progress)
        let flow = makeFlow(store: store)
        #expect(flow.canGoBack)
        flow.goBack()
        #expect(flow.currentStep == .welcome)

        var later = OnboardingProgress(
            currentStep: .connectSources,
            signedInEmail: "alex.tane@example.test"
        )
        store.save(later)
        flow.refreshFromStore()
        #expect(flow.currentStep == .connectSources)
        flow.goBack()
        #expect(flow.currentStep == .goal)
        later.currentStep = .firstPlan
        store.save(later)
        flow.refreshFromStore()
        #expect(!flow.canGoBack)
        flow.goBack()
        #expect(flow.currentStep == .firstPlan)
    }

    @Test func refreshPicksUpAStepViewModelAdvancing() async throws {
        let response = try onboardingFixture("verify-otp.response.json", as: VerifyOtpResponse.self)
        let auth = StubAuthService(verifyResult: .success(response))
        let store = InMemoryOnboardingProgressStore(
            progress: OnboardingProgress(currentStep: .signIn)
        )
        let flow = makeFlow(store: store, auth: auth)
        flow.signIn.email = "alex.tane@example.test"
        flow.signIn.code = "123456"
        let verified = await flow.signIn.verifyCode()
        #expect(verified)
        #expect(flow.currentStep == .signIn)
        flow.refreshFromStore()
        #expect(flow.currentStep == .aboutYou)
        #expect(flow.progress.signedInEmail == "alex.tane@example.test")
    }

    @Test func signInAgainClearsTheExpiredSessionAndReturnsToSignIn() async throws {
        let progress = OnboardingProgress(
            currentStep: .goal,
            signInEmail: "alex.tane@example.test",
            signedInEmail: "alex.tane@example.test"
        )
        let store = InMemoryOnboardingProgressStore(progress: progress)
        let auth = StubAuthService(hasSessionResult: true)
        let flow = makeFlow(store: store, auth: auth)
        #expect(flow.currentStep == .goal)

        await flow.signInAgain()
        #expect(await auth.clearSessionCalls == 1)
        #expect(flow.currentStep == .signIn)
        let saved = try #require(store.load())
        #expect(saved.currentStep == .signIn)
        #expect(saved.signedInEmail == nil)
        #expect(!saved.signInCodeRequested)

        await flow.start()
        #expect(flow.currentStep == .signIn)
        let response = try onboardingFixture("verify-otp.response.json", as: VerifyOtpResponse.self)
        await auth.set(verifyResult: .success(response))
        flow.signIn.email = "alex.tane@example.test"
        flow.signIn.code = "123456"
        #expect(await flow.signIn.verifyCode())
        flow.refreshFromStore()
        #expect(flow.currentStep == .aboutYou)
        #expect(store.load()?.signedInEmail == "alex.tane@example.test")
    }

    @Test func finishNeedsAPlanOutcomeThenClearsProgress() throws {
        let recorder = FinishRecorder()
        let progress = OnboardingProgress(
            currentStep: .firstPlan,
            goalId: "goal-1",
            goalTitle: "Auckland Half Marathon"
        )
        let store = InMemoryOnboardingProgressStore(progress: progress)
        let flow = makeFlow(store: store, recorder: recorder)
        flow.finish()
        #expect(recorder.isEmpty)
        #expect(store.load() != nil)
        #expect(flow.currentStep == .firstPlan)

        flow.firstPlan.prepare()
        #expect(flow.firstPlan.goalTitle == "Auckland Half Marathon")
        #expect(flow.firstPlan.skip())
        flow.finish()
        #expect(recorder.count == 1)
        #expect(store.load() == nil)
        #expect(flow.currentStep == .welcome)
        #expect(flow.progress == OnboardingProgress())
    }
}
