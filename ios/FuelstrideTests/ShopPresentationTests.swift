import FuelstrideDesign
import FuelstrideKit
import Testing
@testable import Fuelstride

@MainActor
@Suite struct ShopPresentationTests {
    private func model(_ list: ShopListData) -> ShopListViewModel {
        ShopPreviewSupport.listModel(state: .content(list, isStale: false))
    }

    @Test func spoonAmountsReadAsSpoons() {
        #expect(ShopFormat.quantity(0.5, unit: .tsp) == "0.5 tsp")
        #expect(ShopFormat.quantity(1.5, unit: .tbsp) == "1.5 tbsp")
        #expect(ShopFormat.quantity(5, unit: .gram) == "5 g")
    }

    @Test func receiptReadsAislesThenTheTrolley() {
        let sections = model(ShopPreviewData.checkedList).receiptSections
        #expect(sections.last?.title == "In the trolley")
        #expect(sections.last?.lines.allSatisfy(\.isTicked) == true)
        #expect(sections.dropLast().allSatisfy { $0.lines.allSatisfy { !$0.isTicked } })
    }

    @Test func theTrolleyTakesShopsEnergyAndNoAislesColour() throws {
        let sections = model(ShopPreviewData.checkedList).receiptSections
        let trolley = try #require(sections.last)
        #expect(trolley.aisle == nil)
        #expect(trolley.energy == .fuel)
        #expect(sections.dropLast().allSatisfy { $0.aisle != nil && $0.energy == nil })
    }

    @Test func aNoticeNeverReplacesTheOfflineStatus() {
        let failure = ShopNotice(kind: .error, title: "Couldn't save that tick")
        let repeated = ShopNotice(kind: .warning, title: "Saved on this phone", repeatsStatus: true)
        let status = "1 ticked change will sync when you're back online."
        #expect(ShopToastStack.visibleNotice(failure, status: status) == failure)
        #expect(ShopToastStack.visibleNotice(repeated, status: status) == nil)
        #expect(ShopToastStack.visibleNotice(repeated, status: nil) == repeated)
        #expect(ShopToastStack.visibleNotice(repeated, status: nil, failure: .offline) == nil)
    }

    @Test func aRepeatedNoticeDoesNotComeBackOnceTheListIsInSync() {
        let shown = ShopPreviewSupport.listModel(
            state: .content(ShopPreviewData.list, isStale: false),
            pending: [ShopPreviewData.oatsID: true],
            notice: ShopNotice(kind: .warning, title: "Saved on this phone", repeatsStatus: true)
        )
        shown.pendingCount = 0
        #expect(shown.notice == nil)
    }

    @Test func rowsKeepTheirActionNamesAndReadTheirPriceBasis() throws {
        let lines = model(ShopPreviewData.list).receiptSections.flatMap(\.lines)
        let oats = try #require(lines.first { $0.id == ShopPreviewData.oatsID })
        #expect(oats.spokenLabel == "Mark Rolled oats as bought")
        #expect(oats.spokenValue?.contains("$4.50 · Your price") == true)
        #expect(oats.price == "4.50")
    }

    @Test func heroTotalIsWhatIsLeftToBuy() {
        let list = ShopPreviewData.list
        let shown = model(list)
        let ticked = list.items.filter(\.checked).map(\.id)
        let inTrolley = ShopPreviewData.estimate.items
            .filter { ticked.contains($0.itemId) }
            .reduce(0) { $0 + $1.estimate.cents }
        #expect(shown.leftToBuyCents == ShopPreviewData.estimate.totalCents - inTrolley)
        #expect(shown.totalSummary.hasPrefix("Estimated total, "))
        #expect(shown.totalSummary.contains(ShopFormat.money(shown.leftToBuyCents)))
        #expect(shown.totalSummary.hasSuffix(shown.estimateSummary))
    }

    @Test func anUnpricedListHasNoTotalAndKeepsTheUnpricedLine() {
        let items = ShopPreviewData.list.items.map { item in
            ShopItem(
                id: item.id,
                name: item.name,
                quantity: item.quantity,
                unit: item.unit,
                aisle: item.aisle,
                estimate: ShopPriceEstimate(cents: 0, basis: .none, observedAt: nil, retailer: nil),
                checked: item.checked
            )
        }
        let list = ShopListData(
            id: ShopPreviewData.listID,
            title: ShopPreviewData.list.title,
            retailer: ShopPreviewData.list.retailer,
            items: items
        )
        let estimate = ShopEstimateData(
            listId: ShopPreviewData.listID,
            totalCents: 0,
            items: items.map { item in
                ShopEstimateItem(
                    itemId: item.id,
                    estimate: ShopPriceEstimate(cents: 0, basis: .none, observedAt: nil, retailer: nil)
                )
            }
        )
        let shown = ShopPreviewSupport.listModel(
            state: .content(list, isStale: false),
            estimateState: .content(estimate, isStale: false)
        )
        #expect(!shown.hasPricedItem)
        #expect(shown.unpricedCount == 3)
        #expect(shown.unpricedDetail.contains("Not counted: 3 items have no price"))
        #expect(model(ShopPreviewData.list).hasPricedItem)
    }

    @Test func syncStatusNamesStaleAndPendingChanges() {
        #expect(model(ShopPreviewData.list).syncStatus == nil)
        let offline = ShopPreviewSupport.listModel(
            state: .content(ShopPreviewData.list, isStale: true),
            pending: [ShopPreviewData.oatsID: true]
        )
        #expect(offline.refreshFailure == .offline)
        #expect(offline.syncStatus?.contains("1 ticked change") == true)
    }
}
