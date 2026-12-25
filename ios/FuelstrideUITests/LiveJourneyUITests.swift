import XCTest

/// The journeys kept in the `full` job: the app against the local test server, with no canned
/// responses. Each asserts what a person would see, so a wrong or dead-end screen fails it.
final class LiveJourneyUITests: LiveServerTestCase {
    /// Signing in to an account with history, through its main screens and out again.
    func testExistingAccount() throws {
        try start(.full)
        tab("Today")
        expect("Readiness")
        tab("Train")
        expect("Week 1")
        tab("Fuel")
        expect("kJ")
        // Adding the week must leave a list with things on it, not "No grocery list yet".
        press("Add week to grocery list")
        press("Add to grocery list")
        expect("On the list")
        press("Done")
        tab("Shop")
        expect("Not counted")
        tab("Coach")
        // The keyboard hides the tab bar; scrolling must bring it back.
        let field = app.textViews.firstMatch.exists ? app.textViews.firstMatch : app.textFields["Message the coach"]
        XCTAssertTrue(field.waitForExistence(timeout: 10), "No message field")
        field.tap()
        XCTAssertTrue(app.keyboards.firstMatch.waitForExistence(timeout: 5), "No keyboard")
        // Dragged in the conversation: the middle of the screen is the message box by now.
        app.coordinate(withNormalizedOffset: CGVector(dx: 0.5, dy: 0.32))
            .press(
                forDuration: 0.05,
                thenDragTo: app.coordinate(withNormalizedOffset: CGVector(dx: 0.5, dy: 0.14))
            )
        XCTAssertTrue(app.keyboards.firstMatch.waitForNonExistence(timeout: 5), "The keyboard stayed up")
        signOut()
        XCTAssertTrue(app.buttons["Get started"].exists, "Signing out did not return to the start")
    }

    /// Stopping the plan leaves Train and Today saying there is none.
    func testStopPlan() throws {
        try start(.full)
        tab("Train")
        expect("Week 1")
        press("Stop plan")
        let confirm = app.alerts.buttons["Stop plan"]
        XCTAssertTrue(confirm.waitForExistence(timeout: 10), "No confirmation")
        shot("stop-confirm")
        confirm.tap()
        expect("No plan yet")
        tab("Today")
        expect("No plan")
    }

    /// A session the server no longer accepts goes back to sign-in, not round and round "Try again".
    func testSessionEnded() throws {
        try start(.full)
        try ask("/__live/set?world=weeks")
        app.terminate()
        app.launch()
        XCTAssertTrue(app.textFields["Email"].waitForExistence(timeout: 30), "Sign-in did not come back")
        Self.signedInWorld = nil
    }

    private func expect(_ text: String) {
        let found = app.descendants(matching: .any)
            .matching(NSPredicate(format: "label CONTAINS %@", text))
            .firstMatch
        XCTAssertTrue(found.waitForExistence(timeout: 20), "Nothing on screen says \(text)")
    }
}
