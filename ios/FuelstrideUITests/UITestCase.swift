import XCTest

/// Shared launch, wait and screenshot helpers for the iOS UI tests.
@MainActor
class FuelstrideUITestCase: XCTestCase {
    func launchApp(
        onboarding: Bool = false,
        signedIn: Bool = true,
        extraEnvironment: [String: String] = [:]
    ) -> XCUIApplication {
        let app = XCUIApplication()
        var environment = [
            "FUELSTRIDE_UI_TEST": "1",
            "FUELSTRIDE_UI_TEST_RESET": "1"
        ]
        if onboarding {
            environment["FUELSTRIDE_UI_TEST_SESSION"] = "0"
        } else {
            environment["FUELSTRIDE_UI_TEST_ONBOARDED"] = "1"
            environment["FUELSTRIDE_UI_TEST_SESSION"] = signedIn ? "1" : "0"
        }
        for (key, value) in extraEnvironment {
            environment[key] = value
        }
        app.launchEnvironment = environment
        app.launch()
        return app
    }

    func capture(_ name: String, app: XCUIApplication) {
        let attachment = XCTAttachment(screenshot: app.screenshot())
        attachment.name = name
        attachment.lifetime = .keepAlways
        add(attachment)
    }

    func waitFor(
        _ element: XCUIElement,
        timeout: TimeInterval = 20,
        file: StaticString = #filePath,
        line: UInt = #line
    ) {
        XCTAssertTrue(element.waitForExistence(timeout: timeout), "Missing \(element)", file: file, line: line)
    }

    func tapTab(_ title: String, app: XCUIApplication) {
        let tab = app.tabBars.buttons[title]
        if tab.waitForExistence(timeout: 5) {
            tab.tap()
        } else {
            waitFor(app.buttons[title].firstMatch)
            app.buttons[title].firstMatch.tap()
        }
    }

    func openSettings(app: XCUIApplication) {
        let settings = app.buttons["Settings"].firstMatch
        waitFor(settings)
        settings.tap()
        waitFor(app.navigationBars["Settings"].firstMatch)
    }

    func tapBack(app: XCUIApplication) {
        let back = app.navigationBars.buttons.firstMatch
        if back.waitForExistence(timeout: 5) {
            back.tap()
        }
    }
}
