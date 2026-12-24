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
        tab("Shop")
        expect("Not counted")
        signOut()
        XCTAssertTrue(app.buttons["Get started"].exists, "Signing out did not return to the start")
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
