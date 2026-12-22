import Testing
@testable import FuelstrideDesign

@Suite struct AccessibilityTextTests {
    @Test func heroNumbersCombineEyebrowValueAndUnit() {
        #expect(
            AccessibilityText.heroNumber(eyebrow: "Readiness", value: "86", unit: "of 100")
                == "Readiness, 86, of 100"
        )
        #expect(AccessibilityText.heroNumber(eyebrow: nil, value: "12,480", unit: "kJ") == "12,480, kJ")
        #expect(AccessibilityText.heroNumber(eyebrow: "Total", value: "86", unit: nil) == "Total, 86")
    }

    @Test func gaugesNameTheirLabelAndValue() {
        #expect(AccessibilityText.gaugeLabel("Readiness") == "Readiness gauge")
        #expect(
            AccessibilityText.gaugeValue(value: "86", unit: "of 100", progress: 0.86)
                == "86 of 100, 86%"
        )
        #expect(AccessibilityText.gaugeValue(value: "0", unit: nil, progress: 0) == "0, 0%")
    }

    @Test func plateRingReadsMacrosAndTotal() {
        let value = AccessibilityText.plateValue(proteinG: 165, carbsG: 420, fatG: 95, total: "12,480 kJ")
        #expect(
            value
                == "Protein 165 g, 24%; Carbohydrate 420 g, 62%; Fat 95 g, 14%. Total 12,480 kJ."
        )
        #expect(AccessibilityText.plateLabel == "Macro split")
        #expect(
            AccessibilityText.plateValue(proteinG: 0, carbsG: 0, fatG: 0, total: "0 kJ")
                == "No macro data yet. Total 0 kJ."
        )
    }

    @Test func skylineSummarisesTheWeekAndEachDay() {
        let days = [
            SkylineDaySummary(label: "M", load: 55, isRest: false),
            SkylineDaySummary(label: "T", load: 92, isRest: false),
            SkylineDaySummary(label: "W", load: 0, isRest: true)
        ]
        #expect(AccessibilityText.skylineLabel == "Training load")
        #expect(AccessibilityText.skylineValue(days) == "Trend from 55 to 0. High 92, low 0.")
        #expect(AccessibilityText.skylineDay(days[0]) == "M, load 55")
        #expect(AccessibilityText.skylineDay(days[1]) == "T, load 92")
        #expect(AccessibilityText.skylineDay(days[2]) == "W, rest day")
        #expect(
            AccessibilityText.skylineDay(SkylineDaySummary(label: "S", load: 40.5, isRest: false))
                == "S, load 40.5"
        )
    }

    @Test func receiptsTillsBadgesAndTilesReadPlainly() {
        #expect(
            AccessibilityText.receiptRow(name: "Kūmara", quantity: "1.2 kg", price: "5.40")
                == "Kūmara, 1.2 kg, 5.40"
        )
        #expect(AccessibilityText.receiptState(ticked: true) == "Ticked")
        #expect(AccessibilityText.receiptState(ticked: false) == "Not ticked")
        #expect(AccessibilityText.tillTotal(cents: 8640) == "$86.40")
        #expect(AccessibilityText.badgeState(filled: true) == "Done")
        #expect(AccessibilityText.badgeState(filled: false) == "Not done")
        #expect(
            AccessibilityText.tileSummary(eyebrow: "Train", value: "40", unit: "min", line: "Easy run")
                == "Train, 40 min, Easy run"
        )
        #expect(AccessibilityText.tileAction(eyebrow: "Train", action: "Done") == "Train, Done")
    }

    @Test func bubblesAndWeekDaysNameTheirSubjects() {
        #expect(AccessibilityText.bubble(isPerson: true, text: "Move it?") == "You: Move it?")
        #expect(AccessibilityText.bubble(isPerson: false, text: "Keep it easy.") == "Coach: Keep it easy.")
        #expect(
            AccessibilityText.weekDay(weekday: "Thu", dayNumber: 18, isToday: true, markerLabel: "Planned")
                == "Thu 18, today, Planned"
        )
        #expect(
            AccessibilityText.weekDay(weekday: "Tue", dayNumber: 16, isToday: false, markerLabel: "Rest day")
                == "Tue 16, Rest day"
        )
        #expect(
            AccessibilityText.weekDay(
                weekday: "Thu",
                dayNumber: 18,
                isToday: true,
                markerLabel: "Planned",
                energyLabel: "Fuel"
            ) == "Thu 18, today, Planned, Fuel"
        )
    }
}
