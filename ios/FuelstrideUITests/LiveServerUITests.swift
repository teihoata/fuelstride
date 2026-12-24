import XCTest

/// The walk through every screen and control. See `LiveServerTestCase`.
@MainActor
final class LiveServerUITests: LiveServerTestCase {
    private func card(containing text: String) -> XCUIElement {
        app.buttons.matching(NSPredicate(format: "label CONTAINS[c] %@", text)).firstMatch
    }

    private func tapIfThere(_ element: XCUIElement) -> Bool {
        var swipes = 0
        while (!element.exists || !element.isHittable) && swipes < 6 {
            app.swipeUp()
            swipes += 1
        }
        guard element.exists, element.isHittable else { return false }
        element.tap()
        return true
    }

    func testA_TodayAndTrain() throws {
        try start(.full)
        pages("today")
        tab("Train")
        pages("train", limit: 9)
        if tapIfThere(card(containing: "Easy run")) {
            pages("planned-or-done")
            back()
        }
        if tapIfThere(card(containing: "bpm")) {
            pages("workout")
            back()
        }
        if press("Regenerate plan") {
            pages("generate")
            if press("Generate plan") {
                _ = app.buttons["Accept plan"].waitForExistence(timeout: 30)
                pages("proposal")
                press("Accept plan")
                _ = app.buttons["Done"].waitForExistence(timeout: 20)
                shot("accepted")
                press("Done", optional: true)
            }
        }
        pages("train-after", limit: 3)
        tab("Today")
        pages("today-after", limit: 3)
    }

    func testB_Fuel() throws {
        try start(.full)
        tab("Fuel")
        pages("fuel")
        if tapIfThere(card(containing: "serving")) {
            pages("recipe")
            back()
        }
        if press("Swap Breakfast") {
            pages("swap", limit: 3)
            back()
        }
        if press("Generate a new week") {
            pages("generate-week")
            if press("Edit preferences") {
                pages("preferences")
                press("Sesame", optional: true)
                press("Save preferences")
                _ = app.buttons["Edit preferences"].waitForExistence(timeout: 15)
                shot("preferences-saved")
            }
            if press("Generate the week", optional: true) || press("Generate week", optional: true) {
                _ = app.buttons["Accept week"].waitForExistence(timeout: 40)
                pages("meal-proposal")
                press("Accept week")
                shot("meals-accepted")
                press("Done", optional: true)
            }
            back()
        }
        if press("Add week to grocery list") {
            pages("add-week", limit: 3)
            if !press("Add to grocery list", optional: true) {
                press("Add to list", optional: true)
            }
            shot("add-week-done")
            back()
        }
        pages("fuel-after", limit: 3)
    }

    func testC_Shop() throws {
        try start(.full)
        tab("Shop")
        pages("shop")
        if press("Retailer") {
            shot("retailers")
            press("New World", optional: true)
            shot("shop-new-world")
        }
        let tick = app.buttons.matching(NSPredicate(format: "label BEGINSWITH 'Mark '")).firstMatch
        if tapIfThere(tick) {
            shot("shop-ticked")
        }
        if press("Add item", optional: true) {
            shot("add-item")
            back()
        }
        if press("Pantry") {
            pages("pantry", limit: 2)
            press("Add item", optional: true)
            shot("pantry-add")
            back()
            back()
        }
        if press("Price book") {
            pages("price-book", limit: 2)
            if press("Add a price by hand", optional: true) || press("Add a price") {
                pages("add-price", limit: 2)
                back()
            }
            if press("Scan a receipt") {
                shot("receipt")
                if press("Choose from Photos", optional: true) {
                    // The picker is another process's, so its first photo is tapped by place.
                    sleep(3)
                    app.coordinate(withNormalizedOffset: CGVector(dx: 0.17, dy: 0.38)).tap()
                    sleep(6)
                    pages("receipt-lines", limit: 4)
                    press("Save", optional: true)
                    shot("receipt-saved")
                }
                back()
            }
            back()
        }
    }

    func testD_Coach() throws {
        try start(.full)
        tab("Coach")
        shot("coach")
        let composer = app.textFields["Message the coach"].firstMatch
        let field = composer.exists ? composer : app.textViews.firstMatch
        if field.waitForExistence(timeout: 10) {
            field.tap()
            field.typeText("Please add bananas to my shopping")
            press("Send message")
            _ = card(containing: "Review").waitForExistence(timeout: 30)
            shot("coach-reply")
            app.swipeDown()
            shot("coach-reply-scrolled")
            if press("Accept", optional: true) {
                shot("coach-accepted")
            }
        }
        tab("Today")
        tab("Coach")
        shot("coach-returned")
    }

    func testE_Settings() throws {
        try start(.full)
        press("Settings")
        pages("settings", limit: 3)
        if press("Account") {
            pages("account")
            if press("Edit profile") {
                pages("edit-profile", limit: 3)
                press("Cancel")
            }
            if press("Edit meal preferences") {
                shot("account-preferences")
                press("Cancel", optional: true)
            }
            back()
        }
        if press("Connections") {
            pages("connections", limit: 6)
            back()
        }
        if press("AI") {
            pages("ai", limit: 3)
            back()
        }
        if press("Privacy and data") {
            pages("privacy", limit: 4)
            if press("Export my data") {
                sleep(3)
                shot("export")
                press("Close", optional: true)
                app.swipeDown(velocity: .fast)
            }
            back()
        }
        walkAgentsAndAbout()
    }

    private func walkAgentsAndAbout() {
        if press("Agents") {
            pages("agents", limit: 3)
            if press("Create a token") {
                let name = app.textFields.firstMatch
                if name.waitForExistence(timeout: 5) {
                    name.tap()
                    name.typeText("My agent\n")
                }
                shot("new-token")
                if press("Create token") {
                    sleep(2)
                    shot("token-secret")
                    press("Done", optional: true)
                    pages("agents-after", limit: 3)
                }
            }
            back()
        }
        if press("Appearance") {
            pages("appearance", limit: 3)
            back()
        }
        if press("About") {
            pages("about", limit: 4)
            back()
        }
    }
}

/// The looks, the failures and the other two people.
extension LiveServerUITests {
    private func chooseAppearance(_ name: String) {
        tab("Today")
        guard press("Settings"), press("Appearance") else { return }
        press(name)
        shot("appearance-\(name.lowercased())")
        back()
        back()
    }

    /// Dark mode and the largest text, over each tab and the settings root.
    private func tour(_ suffix: String) {
        for title in ["Today", "Train", "Fuel", "Shop", "Coach"] {
            tab(title)
            pages("\(title.lowercased())-\(suffix)", limit: title == "Train" ? 7 : 4)
        }
        tab("Today")
        if press("Settings") {
            pages("settings-\(suffix)", limit: 3)
            back()
        }
    }

    func testF_Dark() throws {
        // Through the app's own setting: the simulator kept its light appearance when asked.
        try start(.full)
        chooseAppearance("Dark")
        tour("dark")
        chooseAppearance("System")
    }

    func testG_LargestText() throws {
        try start(.full, largestText: true)
        tour("largest")
    }

    func testH_Faults() throws {
        try start(.full)
        for failure in ["error", "down", "slow"] {
            try fault(failure)
            app.terminate()
            app.launch()
            for title in ["Today", "Train", "Fuel", "Shop", "Coach"] {
                tab(title)
                sleep(failure == "slow" ? 1 : 3)
                shot("\(failure)-\(title.lowercased())")
                if failure == "slow" {
                    sleep(6)
                    shot("\(failure)-\(title.lowercased())-later")
                }
            }
            tab("Today")
            if press("Settings", optional: true) {
                sleep(3)
                shot("\(failure)-settings")
                if press("Account", optional: true) {
                    sleep(3)
                    shot("\(failure)-account")
                    back()
                }
                back()
            }
        }
        try fault("none")
    }

    /// Signed out and back in to a person with nothing yet, then one with two weeks.
    func testI_Empty() throws {
        try start(.empty)
        for title in ["Today", "Train", "Fuel", "Shop", "Coach"] {
            tab(title)
            pages("empty-\(title.lowercased())", limit: 4)
        }
        tab("Train")
        if press("Generate a plan", optional: true) {
            pages("empty-generate", limit: 3)
            if press("Generate plan", optional: true) {
                _ = app.buttons["Accept plan"].waitForExistence(timeout: 30)
                pages("empty-proposal", limit: 3)
                press("Reject", optional: true)
                shot("empty-rejected")
                press("Done", optional: true)
            }
            back()
        }
    }

    func testJ_TwoWeeks() throws {
        try start(.weeks)
        for title in ["Today", "Train", "Fuel", "Shop"] {
            tab(title)
            pages("weeks-\(title.lowercased())", limit: 6)
        }
    }

    /// A session the server no longer accepts goes back to sign-in, not round and round "Try again".
    func testL_SessionEnded() throws {
        try start(.full)
        try ask("/__live/set?world=weeks")
        app.terminate()
        app.launch()
        XCTAssertTrue(app.textFields["Email"].waitForExistence(timeout: 30), "Sign-in did not come back")
        shot("session-ended")
        Self.signedInWorld = nil
    }

    /// The large Apple Health export the script put in Files, through the system picker.
    func testM_HealthImport() throws {
        try start(.full)
        press("Settings")
        press("Connections")
        press("Import Health export")
        shot("import-start")
        press("Choose export.zip")
        let file = app.descendants(matching: .any)
            .matching(NSPredicate(format: "label BEGINSWITH 'export'"))
            .firstMatch
        if !file.waitForExistence(timeout: 8) {
            press("Browse", optional: true)
            press("On My iPhone", optional: true)
        }
        shot("import-picker")
        if !file.waitForExistence(timeout: 8) {
            try stop("The export is not in the picker")
        }
        file.tap()
        press("Open", optional: true, timeout: 2)
        XCTAssertTrue(app.buttons["Start import"].waitForExistence(timeout: 30), "The export was not accepted")
        shot("import-chosen")
        let started = Date()
        press("Start import")
        for step in 0..<3 {
            sleep(3)
            shot("import-progress-\(step)", tree: false)
        }
        XCTAssertTrue(app.buttons["Done"].waitForExistence(timeout: 300), "The import did not finish")
        print("Health import took \(Int(Date().timeIntervalSince(started))) seconds")
        shot("import-done")
        press("Done")
        pages("connections-after-import", limit: 4)
    }

    func testK_DeleteAccount() throws {
        try start(.empty)
        press("Settings")
        press("Privacy and data")
        if press("Delete my data") {
            shot("delete-confirm")
            press("Delete everything")
            _ = app.buttons["Get started"].waitForExistence(timeout: 15)
            shot("deleted")
            Self.signedInWorld = nil
        }
    }
}
