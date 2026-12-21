import Foundation
import FuelstrideKit
import Testing
@testable import Fuelstride

@Suite struct ShopFormattingTests {
    @Test func aisleTitlesUnitsAndQuantities() {
        #expect(ShopFormat.aisleTitle(.meatSeafood) == "Meat and seafood")
        #expect(ShopFormat.aisleTitle(.dairyEggs) == "Dairy and eggs")
        #expect(ShopFormat.unitTitle(.gram) == "g")
        #expect(ShopFormat.unitTitle(.ml) == "mL")
        #expect(ShopFormat.quantity(500, unit: .gram) == "500 g")
        #expect(ShopFormat.quantity(1.5, unit: .cup) == "1.5 cup")
        #expect(ShopFormat.money(450) == "$4.50")
        #expect(ShopFormat.date("2027-03-01") == "01/03/2027")
        #expect(ShopFormat.observedDate("2026-12-12T10:30:00Z") == "12/12/2026")
        #expect(ShopFormat.observedDate("not a date") == nil)
    }

    @Test func estimateSummaryShowsOwnPriceAndNationalAverage() {
        let own = ShopEstimateData(
            listId: "list",
            totalCents: 450,
            items: [
                ShopEstimateItem(
                    itemId: "oats",
                    estimate: ShopPriceEstimate(
                        cents: 450,
                        basis: .ownPrice,
                        observedAt: "2026-12-12T10:30:00Z",
                        retailer: .woolworthsNZ
                    )
                )
            ]
        )
        #expect(ShopFormat.estimateSummary(own) == "From your prices, 12/12/2026")
        let national = ShopEstimateData(
            listId: "list",
            totalCents: 320,
            items: [
                ShopEstimateItem(
                    itemId: "bananas",
                    estimate: ShopPriceEstimate(
                        cents: 320,
                        basis: .nationalAverage,
                        observedAt: nil,
                        retailer: nil
                    )
                )
            ]
        )
        #expect(ShopFormat.estimateSummary(national) == "National average estimate")
    }

    @Test func estimateSummaryShowsFeedMixedNoneAndEmpty() {
        let feed = ShopEstimateData(
            listId: "list",
            totalCents: 200,
            items: [
                ShopEstimateItem(
                    itemId: "milk",
                    estimate: ShopPriceEstimate(
                        cents: 200,
                        basis: .feed,
                        observedAt: "2026-12-18T00:00:00Z",
                        retailer: .newWorld
                    )
                )
            ]
        )
        #expect(ShopFormat.estimateSummary(feed) == "From a licensed feed, 18/12/2026")
        let mixed = ShopEstimateData(
            listId: "list",
            totalCents: 770,
            items: [
                ShopEstimateItem(
                    itemId: "oats",
                    estimate: ShopPriceEstimate(
                        cents: 450,
                        basis: .ownPrice,
                        observedAt: "2026-12-12T10:30:00Z",
                        retailer: .woolworthsNZ
                    )
                ),
                ShopEstimateItem(
                    itemId: "bananas",
                    estimate: ShopPriceEstimate(
                        cents: 320,
                        basis: .nationalAverage,
                        observedAt: nil,
                        retailer: nil
                    )
                )
            ]
        )
        #expect(ShopFormat.estimateSummary(mixed) == "Mixed estimates, 12/12/2026")
        let none = ShopEstimateData(
            listId: "list",
            totalCents: 0,
            items: [
                ShopEstimateItem(
                    itemId: "bread",
                    estimate: ShopPriceEstimate(cents: 0, basis: .none, observedAt: nil, retailer: nil)
                )
            ]
        )
        #expect(ShopFormat.estimateSummary(none) == "No estimate yet")
        #expect(ShopFormat.estimateSummary(ShopEstimateData(listId: "list", totalCents: 0, items: [])) ==
            "Estimated total")
        #expect(ShopFormat.estimateSummary(nil) == "Estimated total")
    }

    @Test func itemEstimateLabelsAndBasisTitles() {
        let estimate = ShopPriceEstimate(
            cents: 450,
            basis: .ownPrice,
            observedAt: nil,
            retailer: nil
        )
        #expect(ShopFormat.itemEstimate(estimate) == "$4.50 · Your price")
        #expect(ShopFormat.itemEstimate(
            ShopPriceEstimate(cents: 0, basis: .none, observedAt: nil, retailer: nil)
        ) == nil)
        #expect(ShopFormat.itemEstimate(nil) == nil)
        #expect(ShopFormat.basisTitle(.nationalAverage) == "National average")
        #expect(ShopFormat.basisTitle(.feed) == "Price feed")
        #expect(ShopFormat.basisTitle(.none) == "No price")
    }

    @Test func retailerNamesAndSearchLinksMatchCoreTable() {
        #expect(ShopRetailers.displayName(.woolworthsNZ) == "Woolworths NZ")
        #expect(ShopRetailers.displayName(.paknsave) == "PAK'nSAVE")
        #expect(ShopRetailers.displayName(.fourSquare) == "Four Square")
        let woolworths = ShopRetailers.searchURL(retailer: .woolworthsNZ, itemName: "  Rolled   oats ")
        #expect(woolworths?.absoluteString ==
            "https://www.woolworths.co.nz/shop/searchproducts?search=Rolled%20oats")
        let paknsave = ShopRetailers.searchURL(retailer: .paknsave, itemName: "Milk")
        #expect(paknsave?.absoluteString ==
            "https://www.paknsave.co.nz/shop/search?pg=1&q=Milk")
        let fourSquare = ShopRetailers.searchURL(retailer: .fourSquare, itemName: "Milk")
        #expect(fourSquare == nil)
        let other = ShopRetailers.searchURL(retailer: .other, itemName: "Milk")
        #expect(other == nil)
        let empty = ShopRetailers.searchURL(retailer: .newWorld, itemName: "   ")
        #expect(empty == nil)
    }

    @Test func shareTextIsGroupedAndIncludesEstimate() {
        let text = ShopFormat.shareText(
            list: ShopPreviewData.checkedList,
            estimate: ShopPreviewData.estimate
        )
        #expect(text.contains("Week of 21/12/2026"))
        #expect(text.contains("At PAK'nSAVE"))
        #expect(text.contains("Produce\n[x] Bananas 6 each"))
        #expect(text.contains("Pantry\n[ ] Rolled oats 500 g"))
        #expect(text.contains("Estimated total $12.80 · Mixed estimates, 16/12/2026"))
        let noEstimate = ShopPreviewData.list.shareText(estimate: nil)
        #expect(noEstimate.contains("[ ] Bananas 6 each"))
        #expect(!noEstimate.contains("Estimated total"))
    }

    @Test func groupingFollowsAisleOrder() {
        let groups = ShopFormat.groupedItems(ShopPreviewData.list.items)
        #expect(groups.map(\.aisle) == [.produce, .dairyEggs, .pantry])
        #expect(groups.map(\.title) == ["Produce", "Dairy and eggs", "Pantry"])
    }

    @Test func localDateRoundTripsInPacificAuckland() {
        let date = ShopFormat.date(fromLocalDate: "2027-03-01")
        #expect(date != nil)
        #expect(date.map { ShopFormat.localDate(from: $0) } == "2027-03-01")
        #expect(ShopFormat.date(fromLocalDate: "not a date") == nil)
    }

    @Test func parsingHandlesDollarsCommasAndInvalidInput() {
        #expect(ShopParsing.decimal("$4.50") == 4.5)
        #expect(ShopParsing.decimal("1,234.5") == 1234.5)
        #expect(ShopParsing.decimal("4,50") == 4.5)
        #expect(ShopParsing.decimal("abc") == nil)
        #expect(ShopParsing.decimal("") == nil)
        #expect(ShopParsing.cents(fromText: "4.50") == 450)
        #expect(ShopParsing.cents(fromText: "0") == nil)
        #expect(ShopParsing.cents(fromText: "-1") == nil)
        #expect(ShopParsing.editablePrice(450) == "4.50")
    }
}
