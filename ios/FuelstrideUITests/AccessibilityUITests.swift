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

    func testLargestTextAndReducedEffectsAcrossTabs() {
        let app = launchApp(extraEnvironment: accessibilityEnvironment)

        waitFor(labelled("Readiness", app: app))
        waitFor(labelled("Threshold intervals", app: app))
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

    func testTodayReadsFromTheCoverDown() {
        let app = launchApp()

        let hero = labelled("Readiness 78 of 100", app: app)
        waitFor(hero)
        XCTAssertTrue(hero.label.contains("Readiness 78 of 100. "), "The hero reads readiness then statement")
        XCTAssertTrue(app.buttons["Settings"].exists)

        // VoiceOver follows the layout: the hero, then the Train and Fuel tiles, then the breakdown.
        let train = app.buttons["Train, Done"]
        let fuel = app.buttons["Fuel, Open"]
        let breakdown = labelled("Resting heart rate, ", app: app)
        waitFor(train)
        XCTAssertTrue(fuel.exists)
        XCTAssertTrue(app.buttons["Train, Skip"].exists)
        XCTAssertLessThan(hero.frame.minY, train.frame.minY)
        XCTAssertLessThan(train.frame.maxY, breakdown.frame.maxY)
    }

    func testAIScreenAccessibilityLabelsAtLargestText() {
        let app = launchApp(extraEnvironment: accessibilityEnvironment)
        openSettings(app: app)
        tapSettingsRow("AI", app: app)
        waitFor(app.navigationBars["AI"])
        waitFor(app.buttons["Get a free key from Google"])
        waitFor(app.buttons["Paste key"])
        waitFor(app.buttons["Check and save"])
        waitFor(app.buttons["Remove my key"])
        let privacy = app.links["Privacy policy"].exists
            ? app.links["Privacy policy"]
            : app.buttons["Privacy policy"]
        XCTAssertTrue(privacy.exists, "Missing Privacy policy link")
        capture("36-largest-text-ai", app: app)
    }

    func testVoiceOverLabelsOnKeyControls() {
        let app = launchApp()

        waitFor(labelled("Readiness", app: app))
        XCTAssertTrue(app.buttons["Settings"].exists)
        for title in ["Today", "Train", "Fuel", "Shop", "Coach"] {
            XCTAssertTrue(tabButton(title, app: app).exists, "Missing \(title) tab button")
        }

        tapTab("Shop", app: app)
        waitFor(app.staticTexts["Estimated total"])
        XCTAssertTrue(app.buttons["Share list"].exists)
        XCTAssertTrue(app.buttons["Copy list"].exists)
        XCTAssertTrue(app.buttons["Mark Rolled oats as bought"].exists)
        XCTAssertTrue(
            app.links["Search for Rolled oats at PAK'nSAVE"].exists
                || app.buttons["Search for Rolled oats at PAK'nSAVE"].exists
        )
        XCTAssertTrue(app.buttons["Already have Rolled oats, add to pantry"].exists)

        tapTab("Coach", app: app)
        waitFor(app.staticTexts["For race week, keep the easy runs short."])
        XCTAssertTrue(app.textFields["Message the coach"].firstMatch.exists)
        XCTAssertTrue(app.buttons["Send message"].exists)
    }
}
