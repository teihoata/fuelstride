import Foundation
import Testing
@testable import FuelstrideKit

@Suite struct GoogleSignInPartsTests {
    @Test func challengeIsTheUnpaddedBase64URLOfTheSHA256() {
        // The example in RFC 7636, appendix B.
        let pkce = PKCE(verifier: "dBjftJeZ4CVP-mB92K27uhbUJU1p1r_wW1gFWFOEjXk")
        #expect(pkce.challenge == "E9Melhoa2OwvFrEMTJguCHaoeK1t8URWbuGJSstw-cM")
    }

    @Test func everyVerifierIsNewAndSafeInAURL() {
        let first = PKCE.generate()
        let second = PKCE.generate()
        #expect(first.verifier != second.verifier)
        #expect(first.verifier.count == 43)
        #expect(first.verifier.allSatisfy { $0.isASCII && ($0.isLetter || $0.isNumber || $0 == "-" || $0 == "_") })
    }

    @Test(arguments: [
        ("cancelled", GoogleSignInProblem.cancelled),
        ("not_allowed", .notAllowed),
        ("expired", .expired),
        ("failed", .failed),
        ("something_new", .failed)
    ])
    func readsEachError(value: String, problem: GoogleSignInProblem) throws {
        let url = try #require(URL(string: "fuelstride://auth/callback?error=\(value)&state=s"))
        let callback = try #require(GoogleSignInCallback(url: url))
        #expect(callback.outcome == .problem(problem))
        #expect(callback.state == "s")
    }

    @Test func readsACode() throws {
        let url = try #require(URL(string: "fuelstride://auth/callback?code=abc&state=s"))
        #expect(GoogleSignInCallback(url: url)?.outcome == .code("abc"))
    }

    @Test(arguments: [
        "https://auth/callback?code=abc&state=s",
        "fuelstride://connections/callback?code=abc&state=s",
        "fuelstride://auth/other?code=abc&state=s",
        "fuelstride://auth/callback?state=s",
        "fuelstride://auth/callback?code=&state=s"
    ])
    func refusesOtherLinks(link: String) throws {
        #expect(GoogleSignInCallback(url: try #require(URL(string: link))) == nil)
    }

    @Test(arguments: [
        GoogleSignInProblem.notAllowed, .expired, .failed, .unavailable, .offline
    ])
    func everyProblemHasItsOwnMessage(problem: GoogleSignInProblem) {
        let others: [GoogleSignInProblem] = [.notAllowed, .expired, .failed, .unavailable, .offline]
        #expect(others.filter { $0.message == problem.message } == [problem])
    }
}

/// Records what the browser sheet was asked and answers with a link.
@MainActor
private final class FakeBrowser {
    var link: URL?
    private(set) var opened: [(url: URL, privateSession: Bool)] = []

    init(_ link: String?) {
        self.link = link.flatMap(URL.init(string:))
    }

    var open: GoogleSignInBrowser {
        { url, privateSession in
            self.opened.append((url, privateSession))
            return self.link
        }
    }
}

@MainActor
@Suite struct GoogleSignInViewModelTests {
    private let signedIn = VerifyOtpResponse(
        accessToken: "a",
        refreshToken: "r",
        user: User(id: "u", email: "alex.tane@example.test", createdAt: "2026-12-22T00:00:00Z")
    )
    private let back = "fuelstride://auth/callback?code=one-time&state=state-1"

    @Test func loadsWhatTheServerOffersOnce() async {
        let auth = StubAuthService()
        let model = GoogleSignInViewModel(auth: auth, store: InMemoryOnboardingProgressStore())
        #expect(model.options == .loading)
        await model.loadOptions()
        await model.loadOptions()
        #expect(model.options == .loaded(SignInOptions(google: true, emailCode: true)))
        #expect(await auth.optionsCalls == 1)
    }

    @Test func offlineAndFailedOptionsCanBeRetried() async {
        let auth = StubAuthService()
        let model = GoogleSignInViewModel(auth: auth, store: InMemoryOnboardingProgressStore())
        await auth.set(optionsResult: .offline)
        await model.loadOptions()
        #expect(model.options == .offline)
        await auth.set(optionsResult: .failure(stubAPIError()))
        await model.loadOptions()
        #expect(model.options == .failed(OnboardingError.api(.internalError).message))
        await auth.set(optionsResult: .success(SignInOptions(google: false, emailCode: false)))
        await model.loadOptions()
        #expect(model.options == .loaded(SignInOptions(google: false, emailCode: false)))
    }

    @Test func aCodeSignsInAndMovesOn() async {
        let auth = StubAuthService()
        await auth.set(finishResult: .success(signedIn))
        let store = InMemoryOnboardingProgressStore()
        let model = GoogleSignInViewModel(auth: auth, store: store)
        let browser = FakeBrowser(back)

        #expect(await model.signIn(browser: browser.open))
        #expect(store.load()?.currentStep == .aboutYou)
        #expect(store.load()?.signedInEmail == "alex.tane@example.test")
        #expect(model.problem == nil)
        #expect(!model.isBusy)
        #expect(browser.opened.map(\.url.absoluteString) == ["https://accounts.example.test/auth"])
        #expect(browser.opened.map(\.privateSession) == [false])
        let finish = await auth.finishCalls
        #expect(finish.map(\.code) == ["one-time"])
        #expect(await auth.challenges == finish.map { PKCE(verifier: $0.verifier).challenge })
    }

    @Test func closingTheSheetLeavesNoError() async {
        let auth = StubAuthService()
        let model = GoogleSignInViewModel(auth: auth, store: InMemoryOnboardingProgressStore())
        #expect(await !model.signIn(browser: FakeBrowser(nil).open))
        #expect(model.problem == nil)
        #expect(!model.isBusy)
    }

    @Test func cancellingAtGoogleSaysNothing() async {
        let auth = StubAuthService()
        let model = GoogleSignInViewModel(auth: auth, store: InMemoryOnboardingProgressStore())
        let link = "fuelstride://auth/callback?error=cancelled&state=state-1"
        #expect(await !model.signIn(browser: FakeBrowser(link).open))
        #expect(model.problem == nil)
    }

    @Test(arguments: [
        "fuelstride://auth/callback?code=one-time&state=another",
        "fuelstride://auth/callback?code=one-time",
        "fuelstride://auth/callback?error=not_allowed",
        "fuelstride://connections/callback?code=one-time&state=state-1"
    ])
    func refusesAnAnswerThatIsNotForThisAttempt(link: String) async {
        let auth = StubAuthService()
        let model = GoogleSignInViewModel(auth: auth, store: InMemoryOnboardingProgressStore())
        #expect(await !model.signIn(browser: FakeBrowser(link).open))
        #expect(model.problem == .failed)
        #expect(await auth.finishCalls.isEmpty)
    }

    @Test func anAccountThatIsNotAllowedCanTryAnother() async {
        let auth = StubAuthService()
        let model = GoogleSignInViewModel(auth: auth, store: InMemoryOnboardingProgressStore())
        let browser = FakeBrowser("fuelstride://auth/callback?error=not_allowed&state=state-1")
        _ = await model.signIn(browser: browser.open)
        #expect(model.problem == .notAllowed)
        browser.link = nil
        _ = await model.signIn(browser: browser.open)
        #expect(model.problem == nil)
        // Still private after a closed sheet, or the refused account would come straight back.
        _ = await model.signIn(browser: browser.open)
        #expect(browser.opened.map(\.privateSession) == [false, true, true])
        let challenges = await auth.challenges
        #expect(Set(challenges).count == 3)
    }

    @Test(arguments: [
        (APIErrorCode.featureUnavailable, GoogleSignInProblem.unavailable),
        (.rateLimited, .api(.rateLimited))
    ])
    func aRefusedStartSaysWhy(code: APIErrorCode, problem: GoogleSignInProblem) async {
        let auth = StubAuthService()
        await auth.set(beginResult: .failure(stubAPIError(code)))
        let model = GoogleSignInViewModel(auth: auth, store: InMemoryOnboardingProgressStore())
        let browser = FakeBrowser(back)
        #expect(await !model.signIn(browser: browser.open))
        #expect(model.problem == problem)
        #expect(browser.opened.isEmpty)
        #expect(await auth.optionsCalls == (problem == .unavailable ? 1 : 0))
    }

    @Test func offlineAtTheStartSaysSo() async {
        let auth = StubAuthService()
        await auth.set(beginResult: .offline)
        let model = GoogleSignInViewModel(auth: auth, store: InMemoryOnboardingProgressStore())
        _ = await model.signIn(browser: FakeBrowser(back).open)
        #expect(model.problem == .offline)
    }

    @Test func aLinkThatIsNotAWebAddressIsNeverOpened() async {
        let auth = StubAuthService()
        await auth.set(beginResult: .success(GoogleSignInTicket(authorizationUrl: "tel:123", state: "state-1")))
        let model = GoogleSignInViewModel(auth: auth, store: InMemoryOnboardingProgressStore())
        let browser = FakeBrowser(back)
        _ = await model.signIn(browser: browser.open)
        #expect(model.problem == .failed)
        #expect(browser.opened.isEmpty)
    }

    @Test func aCodeTheServerRefusesOrCannotBeSentIsSaid() async {
        let auth = StubAuthService()
        await auth.set(finishResult: .failure(stubAPIError(.unauthorized)))
        let store = InMemoryOnboardingProgressStore()
        let model = GoogleSignInViewModel(auth: auth, store: store)
        #expect(await !model.signIn(browser: FakeBrowser(back).open))
        #expect(model.problem == .expired)
        await auth.set(finishResult: .offline)
        #expect(await !model.signIn(browser: FakeBrowser(back).open))
        #expect(model.problem == .offline)
        #expect(store.load() == nil)
    }

    @Test func theCodeFormHidesWhenEmailIsOff() async {
        let auth = StubAuthService()
        await auth.set(optionsResult: .success(SignInOptions(google: true, emailCode: false)))
        let progress = OnboardingProgress(currentStep: .signIn, signInCodeRequested: true)
        let model = SignInViewModel(auth: auth, store: InMemoryOnboardingProgressStore(), initialProgress: progress)
        #expect(model.isAwaitingCode)
        await model.google.loadOptions()
        #expect(!model.isAwaitingCode)
    }
}

@Suite struct GoogleSignInClientTests {
    /// The live client behind onboarding reads what the server sends.
    @Test func theClientAnswersForOnboarding() async throws {
        let transport = StubTransport(json: #"{"google":true,"emailCode":false}"#)
        let auth: any OnboardingAuthService = APIClient(
            baseURL: try #require(URL(string: "https://api.example.test")),
            transport: transport
        )
        #expect(await auth.signInOptions().value == SignInOptions(google: true, emailCode: false))
    }
}
