import XCTest

/// Walks the whole onboarding flow against the stubbed API.
@MainActor
final class OnboardingFlowUITests: FuelstrideUITestCase {
    func testOnboardingFlowReachesToday() {
        let app = launchApp(onboarding: true)

        waitFor(app.buttons["Get started"])
        capture("01-onboarding-welcome", app: app)
        app.buttons["Get started"].tap()

        let email = app.textFields["Email"]
        waitFor(email)
        email.tap()
        email.typeText("alex.tane@example.test")
        capture("02-onboarding-sign-in", app: app)
        app.buttons["Send code"].tap()

        let code = app.textFields["6-digit code"]
        waitFor(code)
        code.tap()
        code.typeText("482913")
        app.buttons["Verify and continue"].tap()

        waitFor(app.staticTexts["About you"])
        capture("03-onboarding-about-you", app: app)
        app.buttons["Skip for now"].tap()

        waitFor(app.staticTexts["Your goal"])
        let title = app.textFields["Goal title"]
        waitFor(title)
        title.tap()
        title.typeText("Auckland Half Marathon")
        capture("04-onboarding-goal", app: app)
        app.buttons["Continue"].firstMatch.tap()

        waitFor(app.staticTexts["Connect your data"])
        waitFor(app.staticTexts["Oura"])
        let healthButton = app.buttons["Allow Apple Health access"]
        waitFor(healthButton)
        healthButton.tap()
        waitFor(app.staticTexts["Apple Health permission asked"])
        capture("05-onboarding-connect", app: app)
        app.buttons["Continue"].firstMatch.tap()

        waitFor(app.staticTexts["AI features"])
        waitFor(app.buttons["Not now"])
        capture("06-onboarding-ai-consent", app: app)
        app.buttons["Not now"].tap()

        waitFor(app.staticTexts["Your AI key"])
        waitFor(app.buttons["Skip for now"])
        capture("06b-onboarding-ai-key", app: app)
        app.buttons["Skip for now"].tap()

        waitFor(app.staticTexts["Setup complete"])
        capture("07-onboarding-first-sync", app: app)
        app.buttons["Continue"].firstMatch.tap()

        waitFor(app.staticTexts["Your first plan"])
        waitFor(app.buttons["Generate my plan"])
        app.buttons["Generate my plan"].tap()
        waitFor(app.staticTexts["Plan generation started"])
        capture("08-onboarding-first-plan", app: app)
        app.buttons["Start using Fuelstride"].tap()

        waitFor(tabButton("Today", app: app))
        waitFor(labelled("Readiness", app: app))
        capture("09-today", app: app)
    }

    func testGoogleSignInReachesAboutYou() {
        let app = launchApp(onboarding: true)

        waitFor(app.buttons["Get started"])
        app.buttons["Get started"].tap()
        let google = app.buttons["Continue with Google"]
        waitFor(google)
        capture("02b-onboarding-sign-in-google", app: app)
        google.tap()

        waitFor(app.staticTexts["About you"])
    }
}
