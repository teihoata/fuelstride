import XCTest

/// Adds an allergy from "Generate the week" and finds it saved, against the stubbed API.
@MainActor
final class MealPreferencesUITests: FuelstrideUITestCase {
    func testAddAnAllergenFromTheGenerateSheet() {
        let app = launchApp()
        tapTab("Fuel", app: app)

        let open = app.buttons["Generate a new week"]
        scrollTo(open, app: app)
        open.tap()
        waitFor(labelled("Peanuts", app: app))

        let edit = app.buttons["Edit preferences"]
        scrollTo(edit, app: app)
        edit.tap()
        let milk = app.buttons["Milk"]
        scrollTo(milk, app: app)
        XCTAssertFalse(milk.isSelected)
        milk.tap()
        XCTAssertTrue(milk.isSelected)
        capture("40-meal-preferences", app: app)

        let save = app.buttons["Save preferences"]
        scrollTo(save, app: app)
        save.tap()
        waitFor(labelled("Peanuts, Milk", app: app))
        capture("41-generate-week-saved", app: app)

        // Opening the editor again reads the saved value back from the server.
        scrollTo(edit, app: app)
        edit.tap()
        waitFor(milk)
        XCTAssertTrue(milk.isSelected)
    }

    private func scrollTo(_ element: XCUIElement, app: XCUIApplication) {
        var swipes = 0
        while !(element.exists && element.isHittable) && swipes < 10 {
            app.swipeUp()
            swipes += 1
        }
        waitFor(element)
    }
}
