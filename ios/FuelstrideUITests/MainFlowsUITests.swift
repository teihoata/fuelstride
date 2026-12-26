import XCTest

/// Walks each main tab and Settings against the stubbed API and captures store screenshots.
@MainActor
final class MainFlowsUITests: FuelstrideUITestCase {
    func testTodayAndSettingsFlow() {
        let app = launchApp()

        waitFor(labelled("Readiness", app: app))
        waitFor(labelled("Readiness 78 of 100", app: app))
        waitFor(labelled("Threshold intervals", app: app))
        capture("10-today", app: app)

        openSettings(app: app)
        waitFor(app.staticTexts["Account"])
        waitFor(app.staticTexts["Connections"])
        waitFor(app.staticTexts["Privacy and data"])
        waitFor(app.staticTexts["Agents"])
        waitFor(app.staticTexts["Appearance"])
        waitFor(app.staticTexts["About"])
        capture("19-settings", app: app)

        tapSettingsRow("Account", app: app)
        waitFor(app.navigationBars["Account"])
        waitFor(app.staticTexts["alex.tane@example.test"])
        waitFor(app.buttons["Edit profile"])
        capture("20-settings-account", app: app)
        tapBack(app: app, to: "Settings")

        tapSettingsRow("Connections", app: app)
        waitFor(app.navigationBars["Connections"])
        waitFor(app.staticTexts["Apple Health"])
        waitFor(app.buttons["Sync now"])
        waitFor(app.staticTexts["Oura"])
        capture("21-settings-connections", app: app)
        tapBack(app: app, to: "Settings")

        checkAIScreen(app: app)

        tapSettingsRow("Privacy and data", app: app)
        waitFor(app.navigationBars["Privacy and data"])
        waitFor(app.switches["Use AI features"])
        waitFor(app.buttons["Export my data"])
        capture("22-settings-privacy", app: app)
        tapBack(app: app, to: "Settings")

        tapSettingsRow("Agents", app: app)
        waitFor(app.navigationBars["Agents"])
        waitFor(app.staticTexts["Connect an AI agent"])
        waitFor(app.staticTexts["Training agent"])
        capture("23-settings-agents", app: app)
        tapBack(app: app, to: "Settings")

        tapSettingsRow("Appearance", app: app)
        waitFor(app.navigationBars["Appearance"])
        waitFor(app.staticTexts["Colour"])
        waitFor(app.staticTexts["Energy units"])
        capture("24-settings-appearance", app: app)
        tapBack(app: app, to: "Settings")

        tapSettingsRow("About", app: app)
        waitFor(app.navigationBars["About"])
        waitFor(app.staticTexts["Fuelstride"])
        waitFor(app.staticTexts.matching(NSPredicate(format: "label BEGINSWITH 'Version '")).firstMatch)
        capture("25-settings-about", app: app)
    }

    private func checkAIScreen(app: XCUIApplication) {
        tapSettingsRow("AI", app: app)
        waitFor(app.navigationBars["AI"])
        waitFor(app.descendants(matching: .any).matching(
            NSPredicate(format: "label CONTAINS 'Using your Gemini key (ends WXYZ)'")
        ).firstMatch)
        waitFor(app.staticTexts["Get a free key from Google"])
        waitFor(app.buttons["Open Google AI Studio"])
        waitFor(app.buttons["Check and save"])
        waitFor(app.buttons["Remove my key"])
        capture("21b-settings-ai", app: app)
        tapBack(app: app, to: "Settings")
    }

    func testTrainFlow() {
        let app = launchApp()
        tapTab("Train", app: app)

        waitFor(app.staticTexts["This week"])
        waitFor(app.staticTexts["Plan calendar"])
        waitFor(app.staticTexts["Threshold intervals"])
        capture("11-train", app: app)

        app.staticTexts["Threshold intervals"].firstMatch.tap()
        waitFor(app.navigationBars["Planned workout"])
        waitFor(app.staticTexts["Build lactate threshold"])
        waitFor(app.staticTexts["Steps"])
        capture("11b-planned-workout", app: app)
    }

    func testWeeklyReviewFlow() {
        let app = launchApp()
        tapTab("Train", app: app)
        let row = app.buttons.matching(NSPredicate(format: "label BEGINSWITH 'Your week'")).firstMatch
        for _ in 0..<8 where !row.isHittable {
            app.swipeUp()
        }
        row.tap()
        waitFor(labelled("Every session done.", app: app))
        capture("26-weekly-review", app: app)

        let ask = app.buttons["Ask the coach"]
        for _ in 0..<4 where !ask.isHittable {
            app.swipeUp()
        }
        ask.tap()
        // The coach opens with the question waiting to be sent.
        let composer = app.textFields["Message the coach"].firstMatch
        waitFor(composer)
        capture("27-coach-question", app: app)
        let isFilled = NSPredicate(format: "value BEGINSWITH 'How was my week'")
        wait(for: [XCTNSPredicateExpectation(predicate: isFilled, object: composer)], timeout: 10)
    }

    func testFuelFlow() {
        let app = launchApp()
        tapTab("Fuel", app: app)

        waitFor(app.staticTexts["Targets"])
        waitFor(app.staticTexts["Meals"])
        waitFor(app.staticTexts["Overnight oats with berries"])
        capture("12-fuel", app: app)

        app.staticTexts["Overnight oats with berries"].firstMatch.tap()
        waitFor(app.staticTexts["Ingredients"])
        waitFor(app.staticTexts["Steps"])
        capture("12b-recipe", app: app)
        tapBack(app: app, to: "Fuel")

        waitFor(app.buttons["Add week to grocery list"])
        waitFor(app.buttons["Generate a new week"])
    }

    func testShopFlow() {
        let app = launchApp()
        tapTab("Shop", app: app)

        waitFor(
            app.descendants(matching: .any)
                .matching(NSPredicate(format: "label BEGINSWITH %@", "Estimated total"))
                .firstMatch
        )
        waitFor(app.buttons["Mark Rolled oats as bought"])
        waitFor(app.buttons["Pantry"])
        waitFor(app.buttons["Price book"])
        capture("13-shop", app: app)

        let tick = app.buttons["Mark Rolled oats as bought"]
        waitFor(tick)
        tick.tap()
        waitFor(app.buttons["Mark Rolled oats as not bought"])
        capture("13b-shop-ticked", app: app)

        app.buttons["Pantry"].tap()
        waitFor(app.staticTexts["1 item in your pantry"])
        waitFor(app.buttons["Rolled oats"])
        capture("14-pantry", app: app)
        waitFor(app.buttons["Done"].firstMatch)
        app.buttons["Done"].firstMatch.tap()

        waitFor(app.buttons["Price book"])
        app.buttons["Price book"].tap()
        waitFor(app.navigationBars["Price book"])
        waitFor(app.buttons["Add a price by hand"])
        waitFor(app.buttons["Scan a receipt"])
        capture("15-price-book", app: app)
    }

    func testShopRecoversWithoutMissingRetailerChips() {
        let app = launchApp(extraEnvironment: ["FUELSTRIDE_UI_TEST_SHOP_EMPTY": "1"])
        tapTab("Shop", app: app)
        let retry = app.buttons["Refresh"].firstMatch
        waitFor(retry)
        retry.tap()
        let chip = app.buttons["PAK'nSAVE"]
        waitFor(chip)
        assertChipVisibleAndHittable(chip, in: app, after: "recovering from an error")

        let from = app.coordinate(withNormalizedOffset: CGVector(dx: 0.5, dy: 0.35))
        let to = app.coordinate(withNormalizedOffset: CGVector(dx: 0.5, dy: 0.75))
        from.press(forDuration: 0.05, thenDragTo: to)
        waitFor(chip)
        assertChipVisibleAndHittable(chip, in: app, after: "a refresh")

        tapTab("Today", app: app)
        tapTab("Shop", app: app)
        waitFor(chip)
        assertChipVisibleAndHittable(chip, in: app, after: "returning to the tab")
    }

    private func assertChipVisibleAndHittable(
        _ chip: XCUIElement,
        in app: XCUIApplication,
        after step: String,
        file: StaticString = #filePath,
        line: UInt = #line
    ) {
        XCTAssertTrue(chip.exists, "Retailer chip missing after \(step)", file: file, line: line)
        XCTAssertTrue(chip.isHittable, "Retailer chip covered after \(step)", file: file, line: line)
        let bar = app.navigationBars.firstMatch
        XCTAssertGreaterThanOrEqual(
            chip.frame.minY,
            bar.frame.maxY,
            "Retailer chip sits under the top bar after \(step)",
            file: file,
            line: line
        )
    }

    func testCoachFlow() {
        let app = launchApp()
        tapTab("Coach", app: app)

        waitFor(app.staticTexts["Coach: For race week, keep the easy runs short."])
        capture("16-coach", app: app)

        let composer = app.textFields["Message the coach"].firstMatch
        waitFor(composer)
        composer.tap()
        composer.typeText("How should I taper?")
        app.buttons["Send message"].tap()

        waitFor(app.staticTexts["Here is your plan."], timeout: 20)
        capture("16b-coach-reply", app: app)
    }
}
