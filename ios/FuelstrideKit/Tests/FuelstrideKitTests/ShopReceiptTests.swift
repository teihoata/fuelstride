import Testing
@testable import FuelstrideKit

@Suite struct ShopReceiptTests {
    private let entries = [
        ShopReceiptEntry(id: "oats", aisle: .pantry, isTicked: false),
        ShopReceiptEntry(id: "eggs", aisle: .dairyEggs, isTicked: true),
        ShopReceiptEntry(id: "kumara", aisle: .produce, isTicked: false),
        ShopReceiptEntry(id: "bananas", aisle: .produce, isTicked: true)
    ]

    @Test func unpricedItemsAreNamedUnderTheTotal() {
        #expect(ShopReceipt.unpricedNote(0) == nil)
        #expect(ShopReceipt.unpricedNote(1) == "Not counted: 1 item has no price")
        #expect(ShopReceipt.unpricedNote(56) == "Not counted: 56 items have no price")
    }

    @Test func aListNeedsAPricedItemBeforeShowingAZeroTotal() {
        #expect(!ShopReceipt.hasPriced([.none, .none]))
        #expect(!ShopReceipt.hasPriced([]))
        #expect(ShopReceipt.hasPriced([.none, .ownPrice]))
        #expect(ShopReceipt.hasPriced([.nationalAverage]))
    }

    @Test func voiceOverReadsAislesInStoreOrderThenTheTrolley() {
        let groups = ShopReceipt.groups(entries)
        #expect(groups.map(\.id) == ["produce", "pantry", "trolley"])
        #expect(groups.flatMap(\.itemIDs) == ["kumara", "oats", "bananas", "eggs"])
        #expect(ShopReceipt.groups([]).isEmpty)
    }

    @Test func totalCountsDownAsItemsGoInTheTrolley() {
        let estimates = ["oats": 450, "eggs": 990, "kumara": 540, "bananas": 320]
        #expect(ShopReceipt.itemsLeft(entries) == 2)
        #expect(ShopReceipt.leftToBuyCents(totalCents: 2300, estimates: estimates, entries: entries) == 990)
        #expect(ShopReceipt.leftToBuyCents(totalCents: 100, estimates: estimates, entries: entries) == 0)
        let done = entries.map { ShopReceiptEntry(id: $0.id, aisle: $0.aisle, isTicked: true) }
        #expect(ShopReceipt.leftToBuyCents(totalCents: 9999, estimates: estimates, entries: done) == 0)
    }

    @Test func pricesCarryAMarkAndALegendWhenTheyAreNotYourOwn() {
        #expect(ShopReceipt.priceText(cents: 405, basis: .ownPrice) == "4.05")
        #expect(ShopReceipt.priceText(cents: 320, basis: .nationalAverage) == "3.20*")
        #expect(ShopReceipt.priceText(cents: 1200, basis: .feed) == "12.00†")
        #expect(ShopReceipt.priceText(cents: nil, basis: nil) == "–")
        #expect(ShopReceipt.priceText(cents: 0, basis: PriceEstimateBasis.none) == "–")
        #expect(ShopReceipt.legend([.ownPrice]).isEmpty)
        #expect(ShopReceipt.legend([.feed, .nationalAverage]) == ["* National average", "† Price feed"])
    }

    @Test func largeQuantitiesReadInKilogramsAndLitres() {
        #expect(ShopReceipt.largeQuantity(1200, unit: "g") == "1.2 kg")
        #expect(ShopReceipt.largeQuantity(1000, unit: "g") == "1 kg")
        #expect(ShopReceipt.largeQuantity(1500, unit: "g") == "1.5 kg")
        #expect(ShopReceipt.largeQuantity(1000, unit: "ml") == "1 L")
        #expect(ShopReceipt.largeQuantity(1250, unit: "g") == "1.25 kg")
        #expect(ShopReceipt.largeQuantity(2005, unit: "ml") == "2.005 L")
        #expect(ShopReceipt.largeQuantity(999, unit: "g") == nil)
        #expect(ShopReceipt.largeQuantity(1200, unit: "each") == nil)
    }

    @Test func heroTextSummaryReadsLabelAmountThenBasis() {
        #expect(
            ShopReceipt.totalSummary(
                label: "Estimated total · 3 items left",
                amount: "$12.80",
                basis: "From your prices, 12/12/2026"
            ) == "Estimated total, 3 items left, $12.80, From your prices, 12/12/2026"
        )
        #expect(
            ShopReceipt.totalSummary(label: "Estimated total", amount: "$0.00", basis: nil)
                == "Estimated total, $0.00"
        )
    }
}
