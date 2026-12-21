import Foundation
import Testing
@testable import FuelstrideKit

@MainActor
@Suite struct SignInViewModelTests {
    private func signedInResponse() throws -> VerifyOtpResponse {
        try onboardingFixture("verify-otp.response.json", as: VerifyOtpResponse.self)
    }

    @Test func validationHelpersMatchTheAPI() {
        #expect(SignInViewModel.isValidEmail("alex.tane@example.test"))
        #expect(!SignInViewModel.isValidEmail(""))
        #expect(!SignInViewModel.isValidEmail("alex@"))
        #expect(!SignInViewModel.isValidEmail("alex@example"))
        #expect(!SignInViewModel.isValidEmail("alex @example.test"))
        #expect(!SignInViewModel.isValidEmail("alex@example..test"))
        #expect(SignInViewModel.isValidCode("123456"))
        #expect(!SignInViewModel.isValidCode("12345"))
        #expect(!SignInViewModel.isValidCode("12345a"))
        #expect(!SignInViewModel.isValidCode("１２３４５６"))
    }

    @Test func emptyAndInvalidEmailShowFieldErrorsWithoutRequesting() async {
        let auth = StubAuthService(requestResult: .success(OkResponse(ok: true)))
        let model = SignInViewModel(auth: auth, store: InMemoryOnboardingProgressStore())
        await model.submitEmail()
        #expect(model.emailError == "Enter your email address.")
        #expect(await auth.requestEmails.isEmpty)

        model.email = "alex@"
        await model.submitEmail()
        #expect(model.emailError == "Enter a valid email, like name@example.com.")
        #expect(await auth.requestEmails.isEmpty)
    }

    @Test func requestingACodeMovesToTheCodePhaseAndSavesTheEmail() async throws {
        let auth = StubAuthService(requestResult: .success(OkResponse(ok: true)))
        let store = InMemoryOnboardingProgressStore()
        let model = SignInViewModel(auth: auth, store: store)
        model.email = "  alex.tane@example.test  "
        await model.submitEmail()

        #expect(model.phase == .code)
        #expect(model.trimmedEmail == "alex.tane@example.test")
        #expect(model.errorMessage == nil)
        #expect(await auth.requestEmails == ["alex.tane@example.test"])
        let saved = try #require(store.load())
        #expect(saved.signInEmail == "alex.tane@example.test")
        #expect(saved.signInCodeRequested)
    }

    @Test func requestingACodeShowsLoadingUntilTheCallReturns() async {
        let auth = StubAuthService(
            requestResult: .success(OkResponse(ok: true)),
            delayNanoseconds: 80_000_000
        )
        let model = SignInViewModel(auth: auth, store: InMemoryOnboardingProgressStore())
        model.email = "alex.tane@example.test"
        let task = Task { await model.submitEmail() }
        try? await Task.sleep(nanoseconds: 20_000_000)
        #expect(model.isLoading)
        #expect(model.phase == .email)
        await task.value
        #expect(!model.isLoading)
        #expect(model.phase == .code)
    }

    @Test func requestFailureAndOfflineAreReported() async {
        let auth = StubAuthService(requestResult: .failure(stubAPIError(.rateLimited)))
        let model = SignInViewModel(auth: auth, store: InMemoryOnboardingProgressStore())
        model.email = "alex.tane@example.test"
        await model.submitEmail()
        #expect(model.error == .api(.rateLimited))
        #expect(model.errorMessage == "Too many tries. Wait a minute, then try again.")
        #expect(model.phase == .email)

        await auth.set(requestResult: .offline)
        await model.submitEmail()
        #expect(model.error == .offline)
        #expect(model.errorMessage?.contains("offline") == true)
        #expect(model.phase == .email)
    }

    @Test func resendNeedsTheEmailAndThenShowsAConfirmation() async {
        let auth = StubAuthService(requestResult: .success(OkResponse(ok: true)))
        let progress = OnboardingProgress(
            currentStep: .signIn,
            signInEmail: "alex.tane@example.test",
            signInCodeRequested: true
        )
        let store = InMemoryOnboardingProgressStore(progress: progress)
        let model = SignInViewModel(auth: auth, store: store, initialProgress: progress)
        #expect(model.phase == .code)
        await model.resendCode()
        #expect(model.statusMessage == "We sent a new code.")
        #expect(await auth.requestEmails == ["alex.tane@example.test"])

        model.editEmail()
        #expect(model.phase == .email)
        #expect(model.code.isEmpty)
        #expect(store.load()?.signInCodeRequested == false)
    }

    @Test func invalidCodeShowsAFieldErrorWithoutVerifying() async {
        let auth = StubAuthService()
        let model = SignInViewModel(auth: auth, store: InMemoryOnboardingProgressStore())
        model.email = "alex.tane@example.test"
        model.code = "12345"
        _ = await model.verifyCode()
        #expect(model.codeError == "The code is 6 digits.")
        model.code = "abcdef"
        _ = await model.verifyCode()
        #expect(model.codeError == "The code is 6 digits.")
        model.code = ""
        _ = await model.verifyCode()
        #expect(model.codeError == "Enter the 6-digit code from your email.")
        #expect(await auth.verifyCalls.isEmpty)
    }

    @Test func verifyingTheCodeSignsInAndAdvancesWithoutKeepingTheCode() async throws {
        let response = try signedInResponse()
        let auth = StubAuthService(verifyResult: .success(response))
        let progress = OnboardingProgress(
            currentStep: .signIn,
            signInEmail: "alex.tane@example.test",
            signInCodeRequested: true
        )
        let store = InMemoryOnboardingProgressStore(progress: progress)
        let model = SignInViewModel(auth: auth, store: store, initialProgress: progress)
        model.code = " 123456 "
        let advanced = await model.verifyCode()

        #expect(advanced)
        #expect(model.isSignedIn)
        #expect(model.errorMessage == nil)
        #expect(model.code.isEmpty)
        #expect(await auth.verifyCalls.first?.email == "alex.tane@example.test")
        #expect(await auth.verifyCalls.first?.code == "123456")
        let saved = try #require(store.load())
        #expect(saved.currentStep == .aboutYou)
        #expect(saved.signedInEmail == "alex.tane@example.test")
        #expect(!saved.signInCodeRequested)
        let encoded = String(data: try JSONEncoder().encode(saved), encoding: .utf8) ?? ""
        #expect(!encoded.contains("123456"))
    }

    @Test func wrongCodeAndOfflineDoNotAdvanceAndCanBeRetried() async throws {
        let auth = StubAuthService(verifyResult: .failure(stubAPIError(.unauthorized)))
        let progress = OnboardingProgress(
            currentStep: .signIn,
            signInEmail: "alex.tane@example.test"
        )
        let store = InMemoryOnboardingProgressStore(progress: progress)
        let model = SignInViewModel(auth: auth, store: store, initialProgress: progress)
        model.code = "123456"
        let first = await model.verifyCode()
        #expect(!first)
        #expect(model.error == .api(.unauthorized))
        #expect(model.errorMessage == "That code isn't right. Check it and try again.")
        #expect(!model.isSignedIn)
        #expect(store.load()?.currentStep == .signIn)

        await auth.set(verifyResult: .offline)
        let second = await model.verifyCode()
        #expect(!second)
        #expect(model.error == .offline)

        let response = try signedInResponse()
        await auth.set(verifyResult: .success(response))
        let third = await model.verifyCode()
        #expect(third)
        #expect(model.isSignedIn)
        #expect(store.load()?.currentStep == .aboutYou)
    }

    @Test func unavailableSignInExplainsThatItIsOff() async {
        let auth = StubAuthService(
            requestResult: .failure(stubAPIError(.featureUnavailable))
        )
        let model = SignInViewModel(auth: auth, store: InMemoryOnboardingProgressStore())
        model.email = "alex.tane@example.test"
        await model.submitEmail()
        #expect(model.errorMessage == "Sign-in by email isn't available right now. Try again later.")
    }
}
