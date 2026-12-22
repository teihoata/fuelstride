import FuelstrideDesign
import SwiftUI

private let doNothing: @Sendable () -> Void = {}

struct ReceiptListSample: View {
    @State private var ticked: Set<String> = ["yoghurt", "eggs"]
    private let sections: [ReceiptSection]

    init() {
        sections = [
            ReceiptSection(id: "produce", title: "Produce", aisle: .produce, lines: [
                ReceiptLine(id: "kumara", name: "Kūmara", quantity: "1.2 kg", price: "5.40"),
                ReceiptLine(id: "berries", name: "Blueberries", quantity: "2 punnets", price: "9.00"),
                ReceiptLine(id: "spinach", name: "Spinach", quantity: "1 bag", price: "3.90")
            ]),
            ReceiptSection(id: "meat", title: "Meat and seafood", aisle: .meatSeafood, lines: [
                ReceiptLine(id: "chicken", name: "Chicken thighs", quantity: "900 g", price: "14.50"),
                ReceiptLine(id: "salmon", name: "Salmon fillets", quantity: "400 g", price: "19.80")
            ]),
            ReceiptSection(id: "pantry", title: "Pantry", aisle: .pantry, lines: [
                ReceiptLine(id: "oats", name: "Rolled oats", quantity: "1.5 kg", price: "6.20"),
                ReceiptLine(id: "soba", name: "Soba noodles", quantity: "2 packs", price: "7.60")
            ]),
            ReceiptSection(id: "trolley", title: "In the trolley", aisle: .household, lines: [
                ReceiptLine(id: "yoghurt", name: "Greek yoghurt", quantity: "1 kg", price: "7.50", isTicked: true),
                ReceiptLine(id: "eggs", name: "Eggs", quantity: "12", price: "9.90", isTicked: true)
            ])
        ]
    }

    var body: some View {
        let shown = sections.map { section in
            ReceiptSection(
                id: section.id,
                title: section.title,
                aisle: section.aisle,
                lines: section.lines.map { line in
                    ReceiptLine(
                        id: line.id,
                        name: line.name,
                        quantity: line.quantity,
                        price: line.price,
                        isTicked: ticked.contains(line.id)
                    )
                }
            )
        }
        VStack(spacing: GeneratedTokens.Spacing.lg) {
            ReceiptList(
                sections: [
                    ReceiptSection(id: "recipe", title: "For 2 servings", lines: [
                        ReceiptLine(id: "a", name: "Rolled oats", quantity: "80 g", price: ""),
                        ReceiptLine(id: "b", name: "Milk", quantity: "250 ml", price: "")
                    ])
                ],
                showsCheckboxes: false
            )
            list(shown)
        }
    }

    private func list(_ shown: [ReceiptSection]) -> some View {
        ReceiptList(
            headerLeading: "Fuelstride",
            headerTrailing: "Week of 21/12/2026",
            sections: shown
        ) { id in
            if ticked.contains(id) {
                ticked.remove(id)
            } else {
                ticked.insert(id)
            }
        }
    }
}

struct ReceiptRowSample: View {
    @State private var ticked = true

    var body: some View {
        ReceiptList(
            sections: [
                ReceiptSection(id: "produce", title: "Produce", aisle: .produce, lines: [
                    ReceiptLine(id: "kumara", name: "Kūmara", quantity: "1.2 kg", price: "5.40", isTicked: ticked),
                    ReceiptLine(id: "berries", name: "Blueberries", quantity: "2 punnets", price: "9.00")
                ])
            ]
        ) { id in
            if id == "kumara" {
                ticked.toggle()
            }
        }
        .padding(.vertical, 4)
    }
}

struct TillTotalSample: View {
    @State private var cents = 8640

    var body: some View {
        VStack(alignment: .leading, spacing: GeneratedTokens.Spacing.lg) {
            TillTotal(cents: cents, label: Statements.itemsLeft(14))
            TillTotal(cents: 0, label: Statements.itemsLeft(0))
            Button("Tick one more") { cents += 540 }
        }
    }
}

struct TicketSample: View {
    var body: some View {
        VStack(alignment: .leading, spacing: GeneratedTokens.Spacing.md) {
            Ticket(
                eyebrow: "Proposal · from your coach",
                title: "Move the long run to Saturday",
                secondaryTitle: "Review",
                footnote: "2 days change across 1 week",
                onSecondary: doNothing
            )
            Ticket(
                eyebrow: "Proposal · training plan",
                title: "Move long run to Saturday",
                accent: .dusk,
                acceptTitle: "Accept",
                secondaryTitle: "Not now",
                onAccept: doNothing,
                onSecondary: doNothing
            ) {
                Text("Thursday becomes easy; Saturday becomes the long run.", role: .bodyMedium)
            }
            Ticket(
                eyebrow: "Proposal · meal swap",
                title: "Swap dinner to salmon soba",
                accent: .fuel,
                acceptTitle: "Accept",
                secondaryTitle: "Not now",
                onAccept: doNothing,
                onSecondary: doNothing
            )
            Ticket(
                eyebrow: "Proposal · grocery list",
                title: "Add 3 items for the week",
                accent: .stride,
                acceptTitle: "Add to list",
                secondaryTitle: nil,
                onAccept: doNothing
            )
        }
    }
}

struct BubbleSample: View {
    var body: some View {
        VStack(alignment: .leading, spacing: GeneratedTokens.Spacing.sm) {
            Bubble("HRV is up 6 ms and you slept 7 h 42. You're good for today's tempo session.")
            Bubble("Can I move the long run to Saturday?", isPerson: true, energy: .dusk)
            Bubble("Yes. Saturday keeps two easy days before it. Here's the change:", isStreaming: true)
            Bubble("Short and clear.", isPerson: true, energy: .fuel)
        }
    }
}

struct FieldHeroSample: View {
    var body: some View {
        Screen(scrolls: false) {
            FieldHero(.fuel) {
                Chip("PAK'nSAVE", isSelected: true)
                TillTotal(cents: 8640, label: Statements.itemsLeft(14))
            }
        }
        .energy(.fuel)
        .frame(height: 260)
    }
}
