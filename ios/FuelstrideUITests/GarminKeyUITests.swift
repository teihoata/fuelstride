import XCTest

/// Connects Garmin with a personal key from Settings, against the stubbed API.
@MainActor
final class GarminKeyUITests: FuelstrideUITestCase {
    func testConnectWithAKeyThenDisconnect() {
        let app = launchApp(extraEnvironment: ["FUELSTRIDE_UI_TEST_GARMIN": "1"])
        openSettings(app: app)
        tapSettingsRow("Connections", app: app)

        let connect = app.buttons["Connect"].firstMatch
        waitFor(connect)
        connect.tap()
        waitFor(app.navigationBars["Garmin"])
        waitFor(app.buttons["Open Garmin Connect"])
        capture("30-garmin-key", app: app)

        // Going away for the key and coming back keeps the screen.
        XCUIDevice.shared.press(.home)
        app.activate()
        waitFor(app.navigationBars["Garmin"])

        enterKey("wrong-example-key", app: app)
        waitFor(labelled("Key not accepted", app: app))
        capture("31-garmin-key-rejected", app: app)

        enterKey("example-key", app: app)
        waitFor(labelled("Garmin connected", app: app))
        waitFor(labelled("Last synced 22/12/2026", app: app), timeout: 40)
        XCTAssertFalse(app.secureTextFields["Garmin key"].exists)
        capture("32-garmin-connected", app: app)

        let disconnect = app.buttons["Disconnect Garmin"]
        scrollTo(disconnect, app: app)
        disconnect.tap()
        let confirm = app.alerts.buttons["Disconnect"]
        waitFor(confirm)
        confirm.tap()
        waitFor(labelled("Connect Garmin", app: app))
        app.buttons["Done"].tap()
        waitFor(app.navigationBars["Connections"])
    }

    private func enterKey(_ key: String, app: XCUIApplication) {
        let field = app.secureTextFields["Garmin key"]
        scrollTo(field, app: app)
        field.tap()
        field.typeText(key + "\n")
        let connect = app.buttons["garmin-connect"]
        scrollTo(connect, app: app)
        connect.tap()
    }

    private func scrollTo(_ element: XCUIElement, app: XCUIApplication) {
        waitFor(element)
        var swipes = 0
        while !element.isHittable && swipes < 6 {
            app.swipeUp()
            swipes += 1
        }
    }
}
