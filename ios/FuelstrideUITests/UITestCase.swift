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

    /// The first element whose VoiceOver label contains the text. Today's hero and tiles read as
    /// one element each.
    func labelled(_ text: String, app: XCUIApplication) -> XCUIElement {
        app.descendants(matching: .any)
            .matching(NSPredicate(format: "label CONTAINS %@", text))
            .firstMatch
    }

    func tabButton(_ title: String, app: XCUIApplication) -> XCUIElement {
        let barButton = app.tabBars.buttons[title]
        if barButton.exists {
            return barButton
        }
        return app.buttons[title].firstMatch
    }

    func tapTab(_ title: String, app: XCUIApplication) {
        let button = tabButton(title, app: app)
        waitFor(button)
        button.tap()
    }

    func openSettings(app: XCUIApplication) {
        let settings = app.buttons["Settings"].firstMatch
        waitFor(settings)
        settings.tap()
        waitFor(app.navigationBars["Settings"].firstMatch)
    }

    func tapSettingsRow(_ title: String, app: XCUIApplication) {
        let row = app.staticTexts[title].firstMatch
        waitFor(row)
        row.tap()
    }

    func tapBack(app: XCUIApplication, to previousTitle: String) {
        let labels = ["Back", "BackButton", previousTitle]
        for label in labels {
            let button = app.buttons[label].firstMatch
            if button.exists, button.isHittable {
                button.tap()
                if reached(previousTitle, app: app) { return }
            }
        }
        let barButton = app.navigationBars.buttons.firstMatch
        if barButton.exists, barButton.isHittable {
            barButton.tap()
            if reached(previousTitle, app: app) { return }
        }
        let named = app.buttons.matching(
            NSPredicate(format: "label CONTAINS[c] 'back' OR identifier CONTAINS[c] 'back'")
        ).firstMatch
        if named.exists, named.isHittable {
            named.tap()
            if reached(previousTitle, app: app) { return }
        }
        for fromRight in [false, true] {
            let start = app.coordinate(withNormalizedOffset: CGVector(dx: fromRight ? 0.98 : 0.02, dy: 0.5))
            let end = app.coordinate(withNormalizedOffset: CGVector(dx: fromRight ? 0.02 : 0.98, dy: 0.5))
            start.press(forDuration: 0.05, thenDragTo: end)
            if reached(previousTitle, app: app) { return }
        }
        // iOS 27's wide layout draws the back chevron at the trailing edge.
        app.coordinate(withNormalizedOffset: CGVector(dx: 0.915, dy: 0.29)).tap()
        if reached(previousTitle, app: app) { return }
        let buttons = app.buttons.allElementsBoundByIndex.map(\.label).joined(separator: ", ")
        XCTFail("Could not go back to \(previousTitle). Buttons: \(buttons)")
    }

    private func reached(_ title: String, app: XCUIApplication) -> Bool {
        app.navigationBars[title].firstMatch.waitForExistence(timeout: 2)
    }
}
