import Foundation
import Testing
@testable import FuelstrideKit

@MainActor
@Suite struct FirstSyncViewModelTests {
    private func summary() -> FirstSyncSummary {
        FirstSyncSummary(
            healthPermission: .requested,
            connectedProviders: [.oura],
            aiProcessing: true
        )
    }

    @Test func successReportsProgressAndTheSummary() async {
        let updates = [
            FirstSyncProgress(stage: "account", detail: "Checking account", fraction: 0.2),
            FirstSyncProgress(stage: "done", detail: "Ready", fraction: 1)
        ]
        let runner = StubFirstSyncRunner(result: .success(summary()), updates: updates)
        let progress = OnboardingProgress(
            currentStep: .firstSync,
            healthPermission: .requested,
            connectedProviders: [.oura],
            aiConsent: AIConsentDraft(selectedSources: [.appleHealth], decision: .allowed)
        )
        let store = InMemoryOnboardingProgressStore(progress: progress)
        let model = FirstSyncViewModel(runner: runner, store: store, initialProgress: progress)
        await model.start()

        #expect(model.state == .succeeded(summary()))
        #expect(model.summary == summary())
        #expect(model.errorMessage == nil)
        #expect(!model.isRunning)
        #expect(model.progress == nil)
        let contexts = await runner.contexts
        #expect(contexts.first == FirstSyncContext(
            healthPermission: .requested,
            connectedProviders: [.oura],
            aiProcessing: true
        ))
        #expect(store.load()?.currentStep == .firstSync)
    }

    @Test func progressUpdatesAreVisibleWhileRunning() async {
        let updates = [
            FirstSyncProgress(stage: "account", detail: "Checking account", fraction: 0.3),
            FirstSyncProgress(stage: "done", detail: "Ready", fraction: 1)
        ]
        let runner = StubFirstSyncRunner(
            result: .success(summary()),
            updates: updates,
            delayNanoseconds: 60_000_000
        )
        let model = FirstSyncViewModel(runner: runner, store: InMemoryOnboardingProgressStore())
        let task = Task { await model.start() }
        try? await Task.sleep(nanoseconds: 20_000_000)
        #expect(model.isRunning)
        #expect(model.progress != nil)
        #expect(model.continueToPlan() == false)
        #expect(model.skip() == false)
        await task.value
        #expect(!model.isRunning)
        #expect(model.state == .succeeded(summary()))
    }

    @Test func failureMapsOfflineAPIAndMessages() async {
        let offline = StubFirstSyncRunner(result: .failure(.offline))
        let model = FirstSyncViewModel(runner: offline, store: InMemoryOnboardingProgressStore())
        await model.start()
        #expect(model.state == .failed(.offline))
        #expect(model.errorMessage?.contains("offline") == true)
        #expect(model.summary == nil)

        let api = StubFirstSyncRunner(result: .failure(.api(.upstreamError)))
        let apiModel = FirstSyncViewModel(runner: api, store: InMemoryOnboardingProgressStore())
        await apiModel.start()
        #expect(apiModel.state == .failed(.api(.upstreamError)))
        #expect(apiModel.errorMessage == "Something went wrong on our side. Try again.")

        let failed = StubFirstSyncRunner(result: .failure(.failed("Sync could not start")))
        let failedModel = FirstSyncViewModel(runner: failed, store: InMemoryOnboardingProgressStore())
        await failedModel.start()
        #expect(failedModel.state == .failed(.custom("Sync could not start")))
        #expect(failedModel.errorMessage == "Sync could not start")
    }

    @Test func retryCanSucceedAfterAFailure() async {
        let runner = StubFirstSyncRunner(result: .failure(.offline))
        let model = FirstSyncViewModel(runner: runner, store: InMemoryOnboardingProgressStore())
        await model.start()
        #expect(model.state == .failed(.offline))

        await runner.set(result: .success(summary()))
        await model.start()
        #expect(model.state == .succeeded(summary()))
        #expect(await runner.contexts.count == 2)
    }

    @Test func continuingRequiresSuccessAndSavesTheNextStep() async throws {
        let runner = StubFirstSyncRunner(result: .success(summary()))
        let store = InMemoryOnboardingProgressStore(
            progress: OnboardingProgress(currentStep: .firstSync)
        )
        let model = FirstSyncViewModel(runner: runner, store: store)
        #expect(model.continueToPlan() == false)
        await model.start()
        #expect(model.continueToPlan())
        #expect(store.load()?.currentStep == .firstPlan)
    }

    @Test func skippingAfterAFailureStillMovesOn() async throws {
        let runner = StubFirstSyncRunner(result: .failure(.failed("No health data")))
        let store = InMemoryOnboardingProgressStore(
            progress: OnboardingProgress(currentStep: .firstSync)
        )
        let model = FirstSyncViewModel(runner: runner, store: store)
        await model.start()
        #expect(model.state == .failed(.custom("No health data")))
        #expect(model.skip())
        #expect(store.load()?.currentStep == .firstPlan)
    }
}
