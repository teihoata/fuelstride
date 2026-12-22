import FuelstrideDesign
import SwiftUI
import Testing
import UIKit
@testable import Fuelstride

private let doNothing: @Sendable () -> Void = {}

/// Checks that the components expose readable accessibility labels, values and traits.
@MainActor
@Suite struct DesignAccessibilityTests {
    struct Element {
        let label: String
        let value: String?
        let traits: UIAccessibilityTraits
    }

    private func host<Content: View>(_ view: Content, energy: Energy = .stride) -> [Element] {
        let content = view
            .padding(20)
            .frame(width: 390, height: 844, alignment: .topLeading)
            .background(Color.white)
            .fuelstrideScheme(Scheme(seed: .brand, isDark: false))
            .dynamicTypeSize(.large)
            .designFrozen()
            .energy(energy)
        let controller = UIHostingController(rootView: content)
        let frame = CGRect(x: 0, y: 0, width: 390, height: 844)
        let window = UIWindow(frame: frame)
        window.rootViewController = controller
        window.makeKeyAndVisible()
        guard let rootView = controller.view else {
            window.isHidden = true
            return []
        }
        rootView.frame = window.bounds
        rootView.setNeedsLayout()
        rootView.layoutIfNeeded()
        RunLoop.main.run(until: Date(timeIntervalSinceNow: 0.05))
        var elements: [Element] = []
        var visited: Set<ObjectIdentifier> = []
        collect(from: rootView, into: &elements, visited: &visited)
        window.isHidden = true
        return elements
    }

    private func collect(
        from object: Any,
        into elements: inout [Element],
        visited: inout Set<ObjectIdentifier>
    ) {
        guard let nsObject = object as? NSObject else { return }
        let identifier = ObjectIdentifier(nsObject)
        guard visited.insert(identifier).inserted else { return }
        let label = nsObject.accessibilityLabel ?? ""
        if !label.isEmpty {
            elements.append(Element(
                label: label,
                value: nsObject.accessibilityValue,
                traits: nsObject.accessibilityTraits
            ))
        }
        if let view = nsObject as? UIView {
            for subview in view.subviews {
                collect(from: subview, into: &elements, visited: &visited)
            }
        }
        let count = nsObject.accessibilityElementCount()
        if count > 0, count < 10_000 {
            for index in 0..<count {
                if let child = nsObject.accessibilityElement(at: index) {
                    collect(from: child, into: &elements, visited: &visited)
                }
            }
        }
        if let children = nsObject.accessibilityElements {
            for child in children {
                collect(from: child, into: &elements, visited: &visited)
            }
        }
    }

    private func labels(in elements: [Element]) -> [String] {
        elements.map(\.label)
    }

    @Test func heroNumberAndArcGaugeHaveLabelsAndValues() {
        let hero = host(HeroNumber(eyebrow: "Readiness", value: 86, unit: "of 100", role: .hero))
        #expect(labels(in: hero).contains("Readiness, 86, of 100"))

        let gauge = host(ArcGauge(progress: 0.86, value: 86, label: "Readiness", unit: "of 100", size: 220))
        let gaugeElement = gauge.first { $0.label == "Readiness gauge" }
        #expect(gaugeElement != nil)
        #expect(gaugeElement?.value?.contains("86") == true)
        #expect(gaugeElement?.value?.contains("86%") == true)
    }

    @Test func loadSkylineNamesEveryDayAndRest() {
        let days = [
            LoadDay(id: "mon", label: "M", load: 55, isFuture: false),
            LoadDay(id: "tue", label: "T", load: 92, isToday: true),
            LoadDay(id: "wed", label: "W", load: 0, isRest: true, isFuture: true)
        ]
        let elements = host(LoadSkyline(days: days, selectedID: "tue") { _ in })
        #expect(labels(in: elements).contains("Training load"))
        #expect(labels(in: elements).contains("M, load 55"))
        #expect(labels(in: elements).contains("T, load 92"))
        #expect(labels(in: elements).contains("W, rest day"))
        let selected = elements.first { $0.label == "T, load 92" }
        #expect(selected?.traits.contains(.button) == true)
        #expect(selected?.traits.contains(.selected) == true)
    }

    @Test func plateRingSummarisesMacrosAndTotal() {
        let elements = host(PlateRing(proteinG: 165, carbsG: 420, fatG: 95, kilojoules: 12_480))
        let ring = elements.first { $0.label == "Macro split" }
        #expect(ring != nil)
        #expect(ring?.value?.contains("Protein 165 g") == true)
        #expect(ring?.value?.contains("Total 12,480 kJ") == true)
    }

    @Test func recipeCoverIsDecorative() {
        let cover = RecipeCover(recipeID: "porridge-with-berries", ingredients: [
            RecipeCoverIngredient(aisle: .dairyEggs, grams: 250),
            RecipeCoverIngredient(aisle: .produce, grams: 120),
            RecipeCoverIngredient(aisle: .pantry, grams: 80)
        ])
        let elements = host(cover.frame(width: 112, height: 112))
        #expect(elements.isEmpty)
    }

    @Test func receiptRowsExposeNamesQuantitiesPricesAndTickedState() {
        let elements = host(ReceiptRow(name: "Kūmara", quantity: "1.2 kg", price: "5.40", isTicked: true) {})
        let row = elements.first { $0.label == "Kūmara, 1.2 kg, 5.40" }
        #expect(row != nil)
        #expect(row?.value == "Ticked")
        #expect(row?.traits.contains(.button) == true)
        #expect(row?.traits.contains(.selected) == true)
    }

    @Test func tillTotalExposesLabelAndFormattedValue() {
        let elements = host(TillTotal(cents: 8640, label: Statements.itemsLeft(14)))
        let total = elements.first { $0.label == "Estimated total · 14 items left" }
        #expect(total?.value == "$86.40")
    }

    @Test func ticketExposesAcceptAndSecondaryButtons() {
        let elements = host(Ticket(
            eyebrow: "Proposal",
            title: "Move long run to Saturday",
            acceptTitle: "Accept",
            secondaryTitle: "Not now",
            onAccept: doNothing,
            onSecondary: doNothing
        ) {
            Text("Two changes this week.", role: .bodyMedium)
        })
        let accept = elements.first { $0.label == "Accept" }
        let secondary = elements.first { $0.label == "Not now" }
        #expect(accept?.traits.contains(.button) == true)
        #expect(secondary?.traits.contains(.button) == true)
        #expect(labels(in: elements).contains("Move long run to Saturday"))
    }

    @Test func bubblesNameTheSpeaker() {
        let coach = host(Bubble("Keep it easy today."))
        #expect(labels(in: coach).contains("Coach: Keep it easy today."))
        let person = host(Bubble("Can I move the long run?", isPerson: true, energy: .dusk))
        #expect(labels(in: person).contains("You: Can I move the long run?"))
    }

    @Test func badgesAndTilesExposeTheirStateAndAction() {
        let badge = host(ScallopBadge(text: "86", isFilled: true, energy: .stride, accessibilityLabel: "Readiness"))
        let badgeElement = badge.first { $0.label == "Readiness" }
        #expect(badgeElement?.value == "Done")

        let tile = host(EnergyTile(
            "Train",
            value: "40",
            unit: "min",
            line: "Easy run",
            actionTitle: "Done",
            energy: .stride
        ) {})
        #expect(labels(in: tile).contains("Train, Done"))
        #expect(labels(in: tile).contains("Train, 40 min, Easy run"))
    }

    @Test func weekStripAndTabGlyphExposeSelectionAndLabels() {
        let days = [
            WeekDay(id: "wed", weekday: "Wed", dayNumber: 17, marker: .planned, plannedEnergy: .stride),
            WeekDay(id: "thu", weekday: "Thu", dayNumber: 18, isToday: true, marker: .planned, plannedEnergy: .fuel)
        ]
        let elements = host(WeekStrip(days: days, selectedID: "thu") { _ in }, energy: .fuel)
        let selected = elements.first { $0.label == "Thu 18, today, Planned" }
        #expect(selected?.traits.contains(.selected) == true)

        let glyph = host(TabGlyph(glyph: GeneratedTokens.Glyphs.today, isFilled: true, size: 32))
        #expect(labels(in: glyph).contains("Today"))
    }
}
