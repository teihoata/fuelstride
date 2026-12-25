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

    /// Stopping the plan leaves Train saying there is none, and Today too unless training is done.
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
        // Once the day's workout is done, Today speaks of the day's training instead of no plan.
        expect(anyOf: [
            "No plan",
            "Easy day. Keep it easy.",
            "Hard day. Eat for it.",
            "Hard day planned. Go by feel."
        ])
    }

    /// Changing the goal from Settings keeps it one goal, and what the form shows is what is stored.
    func testChangeGoal() throws {
        try start(.full)
        tab("Today")
        press("Settings")
        press("Account")
        press("Goal")
        let title = app.textFields["Goal title"]
        XCTAssertTrue(title.waitForExistence(timeout: 20), "The goal form did not open")
        // The end of the field, so the addition goes after the saved title.
        title.coordinate(withNormalizedOffset: CGVector(dx: 0.95, dy: 0.5)).tap()
        title.typeText(" again\n")
        let dated = app.switches["I have a target date"]
        if dated.waitForExistence(timeout: 5), dated.value as? String == "1" {
            // The switch itself, at the trailing end of its row.
            dated.coordinate(withNormalizedOffset: CGVector(dx: 0.93, dy: 0.5)).tap()
        }
        shot("goal-form")
        press("Save goal")
        expect("Goal saved.")
        shot("goal-saved")
        press("Done")
        expect("again")
        press("Goal")
        XCTAssertTrue(title.waitForExistence(timeout: 20), "The goal form did not open again")
        XCTAssertEqual((title.value as? String)?.hasSuffix(" again"), true, "The title was not kept")
        XCTAssertEqual(dated.value as? String, "0", "The removed target date came back")
        back()
        back()
        press("Done")
        tab("Train")
        expect("again")
    }

    /// Accepting next week's meals keeps this week's, and Fuel reaches both.
    func testNextWeekKeepsThisWeek() throws {
        try start(.full)
        tab("Fuel")
        press("Generate a new week")
        press("Next week")
        press("Generate the week")
        XCTAssertTrue(app.buttons["Accept week"].waitForExistence(timeout: 60), "No week to accept")
        press("Accept week")
        expect("take over on that day")
        press("Done")
        // Still this week's meals, with next week beside them.
        XCTAssertTrue(app.buttons["This week"].waitForExistence(timeout: 30), "No week switcher")
        XCTAssertTrue(app.buttons["This week"].isSelected, "Fuel left this week")
        expect("per serving")
        press("Next week")
        expect("This plan starts")
        expect("per serving")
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
        expect(anyOf: [text])
    }

    private func expect(anyOf texts: [String]) {
        let says = texts.map { NSPredicate(format: "label CONTAINS %@", $0) }
        let found = app.descendants(matching: .any)
            .matching(NSCompoundPredicate(orPredicateWithSubpredicates: says))
            .firstMatch
        XCTAssertTrue(
            found.waitForExistence(timeout: 20),
            "Nothing on screen says \(texts.joined(separator: " or "))"
        )
    }
}
