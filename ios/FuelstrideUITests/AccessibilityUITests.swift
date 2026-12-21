import XCTest

/// Checks the main screens with the largest Dynamic Type step, Reduce Motion and
/// Reduce Transparency, and checks that key controls have VoiceOver labels.
@MainActor
final class AccessibilityUITests: FuelstrideUITestCase {
    private let accessibilityEnvironment = [
        "FUELSTRIDE_UI_TEST_LARGEST_TEXT": "1",
        "FUELSTRIDE_UI_TEST_REDUCE_MOTION": "1",
        "FUELSTRIDE_UI_TEST_REDUCE_TRANSPARENCY": "1"
    ]

    // swiftlint:disable:next function_body_length
    func testLargestTextAndReducedEffectsAcrossTabs() {
        let app = launchApp(extraEnvironment: accessibilityEnvironment)

        waitFor(app.staticTexts["Readiness"])
        waitFor(app.staticTexts["Threshold intervals"])
        capture("30-largest-text-today", app: app)

        tapTab("Train", app: app)
        waitFor(app.staticTexts["This week"])
        waitFor(app.staticTexts["Plan calendar"])
        capture("31-largest-text-train", app: app)

        tapTab("Fuel", app: app)
        waitFor(app.staticTexts["Targets"])
        waitFor(app.staticTexts["Overnight oats with berries"])
        capture("32-largest-text-fuel", app: app)

        tapTab("Shop", app: app)
        waitFor(app.staticTexts["Estimated total"])
        waitFor(app.staticTexts["Rolled oats"])
        capture("33-largest-text-shop", app: app)

        tapTab("Coach", app: app)
        waitFor(app.staticTexts["For race week, keep the easy runs short."])
        capture("34-largest-text-coach", app: app)

        tapTab("Today", app: app)
        openSettings(app: app)
        waitFor(app.staticTexts["Privacy and data"])
        capture("35-largest-text-settings", app: app)
    }

    // swiftlint:disable:next function_body_length
    func testVoiceOverLabelsOnKeyControls() {
        let app = launchApp()

        waitFor(app.staticTexts["Readiness"])
        XCTAssertTrue(app.buttons["Settings"].exists)
        XCTAssertTrue(app.tabBars.buttons["Today"].exists)
        XCTAssertTrue(app.tabBars.buttons["Train"].exists)
        XCTAssertTrue(app.tabBars.buttons["Fuel"].exists)
        XCTAssertTrue(app.tabBars.buttons["Shop"].exists)
        XCTAssertTrue(app.tabBars.buttons["Coach"].exists)

        tapTab("Shop", app: app)
        waitFor(app.staticTexts["Estimated total"])
        XCTAssertTrue(app.buttons["Share list"].exists)
        XCTAssertTrue(app.buttons["Copy list"].exists)
        XCTAssertTrue(app.buttons["Mark Rolled oats as bought"].exists)
        XCTAssertTrue(app.buttons["Search for Rolled oats at PAK'nSAVE"].exists)
        XCTAssertTrue(app.buttons["Already have Rolled oats, add to pantry"].exists)

        tapTab("Coach", app: app)
        waitFor(app.staticTexts["For race week, keep the easy runs short."])
        XCTAssertTrue(app.textFields["Message the coach"].firstMatch.exists)
        XCTAssertTrue(app.buttons["Send message"].exists)
    }
}
