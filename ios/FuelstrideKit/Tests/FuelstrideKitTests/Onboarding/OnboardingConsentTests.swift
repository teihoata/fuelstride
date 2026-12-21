import Foundation
import Testing
@testable import FuelstrideKit

@MainActor
@Suite struct AIConsentViewModelTests {
    private func consentResponse() throws -> Consent {
        try onboardingFixture("get-consent.response.json", as: Consent.self)
    }

    @Test func prepareOffersAppleHealthAndAvailableCloudSourcesButNeverStrava() {
        let progress = OnboardingProgress(
            currentStep: .aiConsent,
            availableProviders: [.strava, .oura, .garmin, .oura],
            connectedProviders: [.oura],
            importedFileNames: ["ride.fit"]
        )
        let account = StubAccountService()
        let store = InMemoryOnboardingProgressStore(progress: progress)
        let model = AIConsentViewModel(account: account, store: store, initialProgress: progress)
        model.prepare()

        #expect(model.sources == [.appleHealth, .oura, .garmin, .fileImport])
        #expect(model.withheldSources == [.strava])
        #expect(model.selectedSources == [.appleHealth, .oura, .garmin, .fileImport])
        #expect(store.load()?.aiConsent.selectedSources == [.appleHealth, .oura, .garmin, .fileImport])
    }

    @Test func prepareKeepsEarlierTogglesAndAddsNewlyAvailableSources() throws {
        let progress = OnboardingProgress(
            currentStep: .aiConsent,
            availableProviders: [.oura]
        )
        let store = InMemoryOnboardingProgressStore(progress: progress)
        let model = AIConsentViewModel(
            account: StubAccountService(),
            store: store,
            initialProgress: progress
        )
        model.prepare()
        #expect(model.sources == [.appleHealth, .oura])
        model.setSource(.appleHealth, isOn: false)
        #expect(model.selectedSources == [.oura])
        #expect(store.load()?.aiConsent.selectedSources == [.oura])

        var latest = try #require(store.load())
        latest.availableProviders = [.oura, .withings]
        store.save(latest)
        model.prepare()
        #expect(model.sources == [.appleHealth, .oura, .withings])
        #expect(model.selectedSources == [.oura, .withings])
        #expect(model.isSelected(.appleHealth) == false)
        model.setSource(.withings, isOn: false)
        #expect(store.load()?.aiConsent.selectedSources == [.oura])
        model.setSource(.strava, isOn: true)
        #expect(model.selectedSources == [.oura])
    }

    @Test func allowingAIWithNoSourcesShowsValidation() async {
        let account = StubAccountService()
        let progress = OnboardingProgress(currentStep: .aiConsent)
        let model = AIConsentViewModel(
            account: account,
            store: InMemoryOnboardingProgressStore(progress: progress),
            initialProgress: progress
        )
        model.prepare()
        model.setSource(.appleHealth, isOn: false)
        let allowed = await model.allowAI()
        #expect(!allowed)
        #expect(model.validationMessage == "Choose at least one source, or choose Not now.")
        #expect(await account.updateConsentBodies.isEmpty)
    }

    @Test func allowingAISendsSelectedSourcesInOrderAndAdvances() async throws {
        let consent = try consentResponse()
        let account = StubAccountService(updateConsentResult: .success(consent))
        let progress = OnboardingProgress(
            currentStep: .aiConsent,
            availableProviders: [.oura, .strava]
        )
        let store = InMemoryOnboardingProgressStore(progress: progress)
        let model = AIConsentViewModel(account: account, store: store, initialProgress: progress)
        model.prepare()
        model.setSource(.appleHealth, isOn: false)
        let allowed = await model.allowAI()

        #expect(allowed)
        let bodies = await account.updateConsentBodies
        let body = try #require(bodies.first)
        #expect(body.aiProcessing)
        #expect(body.aiSources == [.oura])
        let saved = try #require(store.load())
        #expect(saved.aiConsent.decision == .allowed)
        #expect(saved.aiConsent.selectedSources == [.oura])
        #expect(saved.currentStep == .firstSync)
    }

    @Test func notNowLeavesAIOffAndAdvances() async throws {
        let consent = try consentResponse()
        let account = StubAccountService(updateConsentResult: .success(consent))
        let progress = OnboardingProgress(currentStep: .aiConsent, availableProviders: [.oura])
        let store = InMemoryOnboardingProgressStore(progress: progress)
        let model = AIConsentViewModel(account: account, store: store, initialProgress: progress)
        let declined = await model.notNow()

        #expect(declined)
        let bodies = await account.updateConsentBodies
        let body = try #require(bodies.first)
        #expect(!body.aiProcessing)
        #expect(body.aiSources.isEmpty)
        let saved = try #require(store.load())
        #expect(saved.aiConsent.decision == .notNow)
        #expect(saved.aiConsent.selectedSources.isEmpty)
        #expect(saved.currentStep == .firstSync)
        #expect(model.selectedSources.isEmpty)
    }

    @Test func consentFailuresAndOfflineStayOnTheStep() async throws {
        let account = StubAccountService(updateConsentResult: .failure(stubAPIError(.internalError)))
        let progress = OnboardingProgress(currentStep: .aiConsent)
        let store = InMemoryOnboardingProgressStore(progress: progress)
        let model = AIConsentViewModel(account: account, store: store, initialProgress: progress)
        model.prepare()
        let first = await model.allowAI()
        #expect(!first)
        #expect(model.error == .api(.internalError))
        #expect(model.errorMessage == "Something went wrong on our side. Try again.")
        #expect(store.load()?.currentStep == .aiConsent)

        await account.set(updateConsentResult: .offline)
        let second = await model.notNow()
        #expect(!second)
        #expect(model.error == .offline)
        #expect(store.load()?.currentStep == .aiConsent)

        let consent = try consentResponse()
        await account.set(updateConsentResult: .success(consent))
        let third = await model.allowAI()
        #expect(third)
        #expect(store.load()?.currentStep == .firstSync)
    }

    @Test func consentShowsLoadingUntilTheCallReturns() async throws {
        let consent = try consentResponse()
        let account = StubAccountService(
            updateConsentResult: .success(consent),
            delayNanoseconds: 80_000_000
        )
        let progress = OnboardingProgress(currentStep: .aiConsent)
        let model = AIConsentViewModel(
            account: account,
            store: InMemoryOnboardingProgressStore(progress: progress),
            initialProgress: progress
        )
        model.prepare()
        let task = Task { await model.allowAI() }
        try? await Task.sleep(nanoseconds: 20_000_000)
        #expect(model.isLoading)
        _ = await task.value
        #expect(!model.isLoading)
    }
}
