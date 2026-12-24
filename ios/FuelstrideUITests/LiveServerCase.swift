import XCTest

/// Drives the real app, with no canned responses, against the local test server
/// (`apps/api/test/realistic/live.ts`) holding months of invented data. The app signs in by email
/// code like anyone; only the server, which is never shipped, can hand the test the code. Skipped
/// unless `FUELSTRIDE_LIVE_URL` names the server.
@MainActor
class LiveServerTestCase: FuelstrideUITestCase {
    enum World: String {
        case full, weeks, empty
    }

    static let email = "mere.parata@example.test"
    /// Whose account the app on this simulator is signed in to; outlives the test runner.
    static var signedInWorld: World? {
        get { UserDefaults.standard.string(forKey: "liveWorld").flatMap(World.init(rawValue:)) }
        set { UserDefaults.standard.set(newValue?.rawValue, forKey: "liveWorld") }
    }

    var app = XCUIApplication()
    private var shots = 0
    private var misses = 0

    private var server: URL {
        get throws {
            let value = ProcessInfo.processInfo.environment["FUELSTRIDE_LIVE_URL"]
            return try XCTUnwrap(value.flatMap(URL.init(string:)), "No live server")
        }
    }

    override func setUpWithError() throws {
        try XCTSkipIf(
            ProcessInfo.processInfo.environment["FUELSTRIDE_LIVE_URL"] == nil,
            "Needs the local live server; see docs/RUNBOOK.md"
        )
        continueAfterFailure = true
    }

    // MARK: Server

    @discardableResult
    func ask(_ path: String) throws -> [String: String] {
        let url = try XCTUnwrap(URL(string: path, relativeTo: server))
        let answered = expectation(description: path)
        nonisolated(unsafe) var body: [String: String] = [:]
        URLSession.shared.dataTask(with: url) { data, _, _ in
            if let data, let json = try? JSONSerialization.jsonObject(with: data) as? [String: String] {
                body = json
            }
            answered.fulfill()
        }.resume()
        // Building a fresh world takes a while.
        wait(for: [answered], timeout: 240)
        return body
    }

    func fault(_ name: String) throws {
        try ask("/__live/set?fault=\(name)")
    }

    // MARK: Launch and sign in

    func start(_ world: World, largestText: Bool = false) throws {
        try ask("/__live/set?world=\(world.rawValue)&fault=none")
        app = XCUIApplication()
        app.launchArguments = largestText
            ? ["-UIPreferredContentSizeCategoryName", "UICTContentSizeCategoryAccessibilityXXXL"]
            : []
        app.launch()
        let welcome = app.buttons["Get started"]
        // A session from another of the test server's worlds is refused, which shows sign-in.
        if !welcome.waitForExistence(timeout: 8), !app.textFields["Email"].exists, Self.signedInWorld != world {
            signOut()
        }
        if welcome.waitForExistence(timeout: 5) || app.textFields["Email"].exists {
            try onboard(world)
        }
        Self.signedInWorld = world
    }

    func signOut() {
        tab("Today")
        guard press("Settings"), press("Account") else { return }
        press("Sign out")
        _ = app.buttons["Get started"].waitForExistence(timeout: 15)
        Self.signedInWorld = nil
    }

    private func signIn() throws {
        press("Get started", optional: true)
        let email = app.textFields["Email"]
        guard email.waitForExistence(timeout: 15) else { return }
        email.tap()
        email.typeText(Self.email)
        shot("sign-in")
        press("Send code")
        let code = app.textFields["6-digit code"]
        guard code.waitForExistence(timeout: 20) else {
            XCTFail("No code field")
            return
        }
        shot("sign-in-code")
        let answer = try ask("/__live/code")
        code.tap()
        code.typeText(answer["code"] ?? "000000")
        press("Verify and continue")
    }

    /// Goes through whichever onboarding steps the app shows, keeping a picture of each. A step
    /// that does not move on, or two and a half minutes in all, stops the test there.
    func onboard(_ world: World) throws {
        try signIn()
        let deadline = Date().addingTimeInterval(150)
        var seen = ""
        var unchanged = 0
        var step = 0
        while !app.tabBars.firstMatch.waitForExistence(timeout: 4) {
            shot("onboarding-\(step)")
            step += 1
            let labels = app.staticTexts.allElementsBoundByIndex.prefix(6).map(\.label).joined()
            unchanged = labels == seen ? unchanged + 1 : 0
            seen = labels
            if unchanged == 2 || Date() > deadline {
                try stop("Onboarding did not reach the tabs")
            }
            takeOnboardingStep()
        }
    }

    private func takeOnboardingStep() {
        let goal = app.textFields["Goal title"]
        let typed = goal.exists ? goal.value as? String ?? "" : ""
        if goal.exists, typed.isEmpty || typed == goal.placeholderValue {
            goal.tap()
            goal.typeText("Auckland Half Marathon\n")
        }
        if app.buttons["Generate my plan"].exists {
            press("Generate my plan", optional: true)
            _ = app.buttons["Start using Fuelstride"].waitForExistence(timeout: 30)
            shot("onboarding-first-plan")
        }
        // Only buttons that are there are pressed: searching for absent ones is what is slow.
        let next = [
            "Start using Fuelstride", "Turn on AI features", "Continue", "Skip for now",
            "Continue without syncing", "Maybe later"
        ]
        if let label = next.first(where: { app.buttons[$0].exists }) {
            press(label, optional: true, timeout: 1)
        }
    }

    /// Ends the test here, with a picture of where it stopped.
    func stop(_ reason: String) throws -> Never {
        shot("stopped")
        continueAfterFailure = false
        XCTFail(reason)
        throw Stopped(reason: reason)
    }

    struct Stopped: Error {
        let reason: String
    }

    /// The system's Apple Health permission sheet, when the simulator shows one.
    func allowHealth() {
        let all = app.descendants(matching: .any)
            .matching(NSPredicate(format: "label BEGINSWITH 'Select All' OR label == 'Turn On All'"))
            .firstMatch
        if all.waitForExistence(timeout: 60) {
            all.tap()
        }
        let allow = app.buttons["Allow"].firstMatch
        if allow.waitForExistence(timeout: 3), allow.isHittable {
            allow.tap()
        } else if app.buttons["Don’t Allow"].exists {
            app.buttons["Don’t Allow"].tap()
        }
    }

    // MARK: Acting

    /// The first control with this label, or whose label starts with it.
    func control(_ label: String) -> XCUIElement {
        for query in [app.buttons, app.switches, app.staticTexts] where query[label].firstMatch.exists {
            return query[label].firstMatch
        }
        return app.descendants(matching: .any)
            .matching(NSPredicate(format: "label BEGINSWITH %@", label))
            .firstMatch
    }

    /// Scrolls to the control and taps it. A missing one is a failure unless `optional`.
    @discardableResult
    func press(_ label: String, optional: Bool = false, timeout: TimeInterval = 8) -> Bool {
        _ = control(label).waitForExistence(timeout: timeout)
        var element = control(label)
        var swipes = 0
        while (!element.exists || !element.isHittable) && swipes < (optional ? 2 : 8) {
            app.swipeUp()
            swipes += 1
            element = control(label)
        }
        if !element.exists || !element.isHittable {
            for _ in 0..<swipes * 4 {
                scrollBack()
                element = control(label)
                if element.exists, element.isHittable { break }
            }
        }
        guard element.exists, element.isHittable else {
            if !optional {
                missing(label)
            }
            return false
        }
        misses = 0
        element.tap()
        return true
    }

    func tab(_ title: String) {
        let button = app.tabBars.buttons[title]
        if !button.exists || !button.isHittable {
            app.swipeDown()
        }
        if button.waitForExistence(timeout: 5) {
            misses = 0
            button.tap()
        } else {
            press(title)
        }
    }

    /// Leaves the screen on top: a sheet's close button or the navigation bar's back.
    func back() {
        // The back button first: a sheet's own "Done" would close everything pushed inside it.
        let pushed = app.navigationBars.buttons["BackButton"].firstMatch
        if pushed.exists, pushed.isHittable {
            pushed.tap()
            return
        }
        for label in ["Done", "Close", "Cancel"] where app.buttons[label].firstMatch.isHittable {
            app.buttons[label].firstMatch.tap()
            return
        }
        let bar = app.navigationBars.buttons.firstMatch
        if bar.exists, bar.isHittable {
            bar.tap()
            return
        }
        app.coordinate(withNormalizedOffset: CGVector(dx: 0.02, dy: 0.5))
            .press(forDuration: 0.05, thenDragTo: app.coordinate(withNormalizedOffset: CGVector(dx: 0.9, dy: 0.5)))
    }

    /// Notes a control that should be there. Signed out, or three in a row, means the test is
    /// lost, and it ends rather than spending a minute on each control that follows.
    private func missing(_ label: String) {
        shot("missing")
        misses += 1
        let signedOut = app.buttons["Get started"].exists || app.textFields["Email"].exists
        if signedOut || misses >= 3 {
            continueAfterFailure = false
        }
        XCTFail(signedOut ? "Signed out before \(label)" : "Cannot press \(label)")
    }

    // MARK: Looking

    /// Keeps a picture and the accessibility tree of what is on screen.
    func shot(_ name: String, tree: Bool = true) {
        shots += 1
        let number = String(format: "%02d", min(shots, 99))
        let test = self.name.split(separator: " ").last?.dropLast().prefix(30) ?? "live"
        // Written straight to the host, so a run cut short still leaves what it saw.
        guard let folder = ProcessInfo.processInfo.environment["FUELSTRIDE_LIVE_SHOTS"] else { return }
        let file = URL(fileURLWithPath: folder).appendingPathComponent("\(test)-\(number)-\(name)")
        do {
            try app.screenshot().pngRepresentation.write(to: file.appendingPathExtension("png"))
            if tree {
                let tree = file.appendingPathExtension("txt")
                try app.debugDescription.write(to: tree, atomically: true, encoding: .utf8)
            }
        } catch {
            XCTFail("Cannot keep \(name): \(error)")
        }
    }

    /// Pictures of a whole scrolling screen, then back to the top.
    func pages(_ name: String, limit: Int = 7) {
        _ = app.activityIndicators.firstMatch.waitForNonExistence(timeout: 10)
        var last = Data()
        var page = 0
        while page < limit {
            let now = app.screenshot().pngRepresentation
            if now == last { break }
            last = now
            shot("\(name)-\(page)", tree: page == 0)
            app.swipeUp(velocity: .slow)
            page += 1
        }
        // The last swipe moved nothing. One swipe too many would pull a sheet shut.
        for _ in 0..<max(page - 1, 0) * 4 {
            scrollBack()
        }
    }

    /// Scrolls up the content a little, held at the end so there is no momentum. A sheet that is
    /// already at its top springs back from a drag this short, where a swipe would close it.
    func scrollBack() {
        let from = app.coordinate(withNormalizedOffset: CGVector(dx: 0.5, dy: 0.45))
        let to = app.coordinate(withNormalizedOffset: CGVector(dx: 0.5, dy: 0.7))
        from.press(forDuration: 0.05, thenDragTo: to, withVelocity: .default, thenHoldForDuration: 0.1)
    }
}
