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
        waitFor(estimatedTotal(app))
        waitFor(app.buttons["Mark Rolled oats as bought"])
        capture("33-largest-text-shop", app: app)

        tapTab("Coach", app: app)
        waitFor(app.staticTexts["Coach: For race week, keep the easy runs short."])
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
        waitFor(labelled("Using your Gemini key (ends WXYZ)", app: app))

        let openPage = app.buttons["Open Google AI Studio"]
        scrollTo(openPage, in: app)
        XCTAssertTrue(openPage.exists, "Missing Open Google AI Studio button")

        let paste = app.buttons["Paste key"]
        scrollTo(paste, in: app)
        XCTAssertTrue(paste.exists, "Missing Paste key button")

        let check = app.buttons["Check and save"]
        scrollTo(check, in: app)
        XCTAssertTrue(check.exists, "Missing Check and save button")

        let privacyLink = app.links["Privacy policy"]
        let privacyButton = app.buttons["Privacy policy"]
        for _ in 0..<8 {
            if (privacyLink.exists && privacyLink.isHittable)
                || (privacyButton.exists && privacyButton.isHittable) {
                break
            }
            app.swipeUp()
        }
        XCTAssertTrue(privacyLink.exists || privacyButton.exists, "Missing Privacy policy link")

        let remove = app.buttons["Remove my key"]
        scrollTo(remove, in: app)
        XCTAssertTrue(remove.exists, "Missing Remove my key button")
        capture("36-largest-text-ai", app: app)
    }

    private func scrollTo(_ element: XCUIElement, in app: XCUIApplication, maxSwipes: Int = 8) {
        for _ in 0..<maxSwipes {
            if element.exists && element.isHittable { return }
            app.swipeUp()
        }
    }

    func testVoiceOverLabelsOnKeyControls() {
        let app = launchApp()

        waitFor(labelled("Readiness", app: app))
        XCTAssertTrue(app.buttons["Settings"].exists)
        for title in ["Today", "Train", "Fuel", "Shop", "Coach"] {
            XCTAssertTrue(tabButton(title, app: app).exists, "Missing \(title) tab button")
        }

        tapTab("Shop", app: app)
        let total = estimatedTotal(app)
        waitFor(total)
        XCTAssertTrue(total.label.contains("left, $"), "The total should read its label then amount")
        XCTAssertTrue(app.buttons["Share list"].exists)
        XCTAssertTrue(app.buttons["Copy list"].exists)
        let oats = app.buttons["Mark Rolled oats as bought"]
        XCTAssertTrue(oats.exists)
        let retailer = app.buttons["PAK'nSAVE"]
        XCTAssertTrue(retailer.exists)
        // VoiceOver reads top to bottom: retailer, total, the list, then the actions below it.
        XCTAssertLessThan(retailer.frame.minY, total.frame.minY)
        XCTAssertLessThan(total.frame.minY, oats.frame.minY)
        XCTAssertLessThan(oats.frame.minY, app.buttons["Scan receipt"].frame.minY)
        tapTab("Coach", app: app)
        waitFor(app.staticTexts["Coach: For race week, keep the easy runs short."])
        XCTAssertTrue(app.textFields["Message the coach"].firstMatch.exists)
        XCTAssertTrue(app.buttons["Send message"].exists)

        // Last, because an open menu would swallow the next tap.
        tapTab("Shop", app: app)
        waitFor(app.buttons["More for Rolled oats"])
        app.buttons["More for Rolled oats"].tap()
        waitFor(app.buttons["Search for Rolled oats at PAK'nSAVE"])
        XCTAssertTrue(app.buttons["Already have Rolled oats, add to pantry"].exists)
    }

    private func estimatedTotal(_ app: XCUIApplication) -> XCUIElement {
        app.descendants(matching: .any)
            .matching(NSPredicate(format: "label BEGINSWITH %@", "Estimated total"))
            .firstMatch
    }
}
