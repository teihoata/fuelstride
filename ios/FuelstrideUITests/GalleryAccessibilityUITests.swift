import XCTest

/// Checks the real accessibility tree of the rendered design gallery when UI tests run in the
/// full iOS job. The label and value wording itself is unit-tested in `FuelstrideDesign`.
@MainActor
final class GalleryAccessibilityUITests: FuelstrideUITestCase {
    func testGalleryExposesComponentLabelsAndValues() {
        let app = launchApp(extraEnvironment: ["FUELSTRIDE_UI_TEST_GALLERY": "1"])

        let gauges = app.descendants(matching: .any)
            .matching(NSPredicate(format: "label == %@", "Readiness gauge"))
        XCTAssertTrue(reveal(gauges.firstMatch, app: app), "Missing readiness gauge")
        let gaugeValues = gauges.allElementsBoundByIndex.compactMap { $0.value as? String }
        XCTAssertTrue(
            gaugeValues.contains { $0.contains("86 of 100, 86%") },
            "Readiness gauge values were \(gaugeValues)"
        )

        let hero = element(in: app, label: "Readiness, 86, of 100")
        XCTAssertTrue(reveal(hero, app: app), "Missing hero number")

        let skyline = element(in: app, label: "Training load")
        XCTAssertTrue(reveal(skyline, app: app), "Missing training-load skyline")
        XCTAssertTrue(reveal(app.buttons["T, load 92"], app: app), "Missing skyline day")

        let plate = element(in: app, label: "Macro split")
        XCTAssertTrue(reveal(plate, app: app), "Missing macro plate")
        let plateValue = valueText(plate)
        XCTAssertTrue(plateValue.contains("Protein 165 g"), "Macro split value was \(plateValue)")

        let receiptRow = element(in: app, label: "Kūmara, 1.2 kg, 5.40")
        XCTAssertTrue(reveal(receiptRow, app: app), "Missing receipt row")
        let receiptValue = valueText(receiptRow)
        XCTAssertTrue(receiptValue.contains("Not ticked"), "Receipt row value was \(receiptValue)")

        let till = element(in: app, label: "Estimated total · 14 items left")
        XCTAssertTrue(reveal(till, app: app), "Missing till total")
        let tillValue = valueText(till)
        XCTAssertTrue(tillValue.contains("$86.40"), "Till total value was \(tillValue)")

        let coachBubble = element(
            in: app,
            label: "Coach: HRV is up 6 ms and you slept 7 h 42. You're good for today's tempo session."
        )
        XCTAssertTrue(reveal(coachBubble, app: app), "Missing coach bubble")

        XCTAssertTrue(reveal(app.buttons["Accept"].firstMatch, app: app), "Missing Accept button")
        XCTAssertTrue(reveal(app.buttons["Not now"].firstMatch, app: app), "Missing secondary ticket button")
        capture("gallery-accessibility", app: app)
    }

    private func element(in app: XCUIApplication, label: String) -> XCUIElement {
        app.descendants(matching: .any)
            .matching(NSPredicate(format: "label == %@", label))
            .firstMatch
    }

    private func valueText(_ element: XCUIElement) -> String {
        (element.value as? String) ?? "nil"
    }

    private func reveal(_ element: XCUIElement, app: XCUIApplication) -> Bool {
        for _ in 0..<24 {
            if element.exists {
                return true
            }
            app.swipeUp(velocity: .fast)
        }
        return element.exists
    }
}
