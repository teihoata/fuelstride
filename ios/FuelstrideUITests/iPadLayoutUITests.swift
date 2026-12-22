import XCTest

/// Checks the main screens and Settings fit on an iPad in portrait and landscape.
@MainActor
final class PadLayoutUITests: FuelstrideUITestCase {
    func testMainScreensOnIPad() {
        let app = launchApp()

        waitFor(labelled("Readiness", app: app))
        waitFor(labelled("Threshold intervals", app: app))
        capture("40-ipad-today-portrait", app: app)

        tapTab("Train", app: app)
        waitFor(app.staticTexts["Plan calendar"])
        capture("41-ipad-train-portrait", app: app)

        tapTab("Fuel", app: app)
        waitFor(app.staticTexts["Targets"])
        capture("42-ipad-fuel-portrait", app: app)

        tapTab("Shop", app: app)
        waitFor(
            app.descendants(matching: .any)
                .matching(NSPredicate(format: "label BEGINSWITH %@", "Estimated total"))
                .firstMatch
        )
        capture("43-ipad-shop-portrait", app: app)

        tapTab("Coach", app: app)
        waitFor(app.staticTexts["Coach: For race week, keep the easy runs short."])
        capture("44-ipad-coach-portrait", app: app)

        tapTab("Today", app: app)
        openSettings(app: app)
        waitFor(app.staticTexts["Appearance"])
        capture("45-ipad-settings-portrait", app: app)
        app.buttons["Done"].firstMatch.tap()

        XCUIDevice.shared.orientation = .landscapeLeft
        waitFor(labelled("Readiness", app: app))
        capture("46-ipad-today-landscape", app: app)
        tapTab("Fuel", app: app)
        waitFor(app.staticTexts["Targets"])
        XCTAssertTrue(app.staticTexts["Overnight oats with berries"].exists)
        capture("47-ipad-fuel-landscape", app: app)
        XCUIDevice.shared.orientation = .portrait
    }
}
