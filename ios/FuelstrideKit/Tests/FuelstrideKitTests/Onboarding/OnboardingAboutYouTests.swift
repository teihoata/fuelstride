import Foundation
import Testing
@testable import FuelstrideKit

@MainActor
@Suite struct AboutYouViewModelTests {
    private func meResponse() throws -> MeResponse {
        try onboardingFixture("get-me.response.json", as: MeResponse.self)
    }

    @Test func anExistingProfileFillsTheFields() async throws {
        let me = try onboardingFixture("get-me.response.json", as: MeResponse.self)
        let account = StubAccountService(meResult: .success(me))
        let model = AboutYouViewModel(account: account, store: InMemoryOnboardingProgressStore())
        await model.loadSaved()
        #expect(model.birthYear == me.profile.birthYear.map(String.init) ?? "")
        #expect(model.sex == me.profile.sex)
        #expect(!model.heightCm.isEmpty)
    }

    @Test func emptyFieldsAreValidAndSkipTheNetworkCall() async throws {
        let account = StubAccountService()
        let store = InMemoryOnboardingProgressStore()
        let model = AboutYouViewModel(account: account, store: store) { testNow() }
        #expect(model.validate())
        #expect(model.makeUpdateBody() == nil)
        let advanced = await model.submit()
        #expect(advanced)
        #expect(await account.updateMeBodies.isEmpty)
        let saved = try #require(store.load())
        #expect(saved.currentStep == .goal)
    }

    @Test func validationCoversEachOptionalField() {
        let model = AboutYouViewModel(
            account: StubAccountService(),
            store: InMemoryOnboardingProgressStore()
        ) { testNow() }
        model.birthYear = "1899"
        #expect(!model.validate())
        #expect(model.birthYearError == "Enter a birth year between 1900 and 2026.")
        model.birthYear = "2027"
        #expect(!model.validate())
        model.birthYear = "nineteen"
        #expect(!model.validate())
        #expect(model.birthYearError == "Enter your birth year as a 4-digit number, for example 1990.")
        model.birthYear = "1990"
        #expect(model.validate())
        #expect(model.birthYearError == nil)

        model.heightCm = "tall"
        #expect(!model.validate())
        #expect(model.heightError == "Enter your height in centimetres, for example 175.")
        model.heightCm = "251"
        #expect(!model.validate())
        #expect(model.heightError == "Enter a height between 50 and 250 cm.")
        model.heightCm = "171,5"
        #expect(model.validate())
        #expect(model.heightError == nil)

        model.weightKg = "19"
        #expect(!model.validate())
        #expect(model.weightError == "Enter a weight between 20 and 500 kg.")
        model.weightKg = "not a number"
        #expect(!model.validate())
        #expect(model.weightError == "Enter your weight in kilograms, for example 70.")
        model.weightKg = "68.4"
        #expect(model.validate())
        #expect(model.weightError == nil)
    }

    @Test func savingDetailsSendsOnlyEnteredFieldsAndAdvances() async throws {
        let me = try meResponse()
        let account = StubAccountService(updateMeResult: .success(me))
        let store = InMemoryOnboardingProgressStore()
        let model = AboutYouViewModel(account: account, store: store) { testNow() }
        model.birthYear = " 1990 "
        model.sex = .female
        model.heightCm = "171.5"
        model.weightKg = "68"
        let advanced = await model.submit()

        #expect(advanced)
        let bodies = await account.updateMeBodies
        let body = try #require(bodies.first)
        #expect(body.birthYear == 1990)
        #expect(body.sex == .female)
        #expect(body.heightCm == 171.5)
        #expect(body.weightKg == 68)
        let saved = try #require(store.load())
        #expect(saved.aboutYou.birthYear == "1990")
        #expect(saved.aboutYou.sex == .female)
        #expect(saved.currentStep == .goal)
    }

    @Test func savingDetailsShowsLoadingUntilTheCallReturns() async throws {
        let me = try meResponse()
        let account = StubAccountService(
            updateMeResult: .success(me),
            delayNanoseconds: 80_000_000
        )
        let model = AboutYouViewModel(
            account: account,
            store: InMemoryOnboardingProgressStore()
        ) { testNow() }
        model.heightCm = "175"
        let task = Task { await model.submit() }
        try? await Task.sleep(nanoseconds: 20_000_000)
        #expect(model.isLoading)
        _ = await task.value
        #expect(!model.isLoading)
    }

    @Test func failedSaveKeepsTheStepAndCanBeRetried() async throws {
        let account = StubAccountService(updateMeResult: .failure(stubAPIError(.internalError)))
        let store = InMemoryOnboardingProgressStore()
        let model = AboutYouViewModel(account: account, store: store) { testNow() }
        model.weightKg = "70"
        let first = await model.submit()
        #expect(!first)
        #expect(model.error == .api(.internalError))
        #expect(model.errorMessage == "Something went wrong on our side. Try again.")
        #expect(store.load()?.currentStep != .goal)

        await account.set(updateMeResult: .offline)
        let second = await model.submit()
        #expect(!second)
        #expect(model.error == .offline)

        let me = try meResponse()
        await account.set(updateMeResult: .success(me))
        let third = await model.submit()
        #expect(third)
        #expect(model.errorMessage == nil)
        #expect(store.load()?.currentStep == .goal)
    }

    @Test func skippingAdvancesWithoutSavingOrValidating() async {
        let account = StubAccountService()
        let store = InMemoryOnboardingProgressStore()
        let model = AboutYouViewModel(account: account, store: store) { testNow() }
        model.birthYear = "not a year"
        #expect(model.skip())
        #expect(await account.updateMeBodies.isEmpty)
        #expect(store.load()?.currentStep == .goal)
    }
}
