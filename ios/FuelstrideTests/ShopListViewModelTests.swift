import Foundation
import FuelstrideKit
import Testing
@testable import Fuelstride

@MainActor
@Suite struct ShopListViewModelTests {
    @Test func startsLoading() {
        let model = ShopListViewModel(service: ShopStubService())
        #expect(model.state == .loading)
        #expect(model.estimateState == .loading)
        #expect(model.retailersState == .loading)
    }

    @Test func loadShowsFreshContentEstimateAndRetailers() async {
        let stub = ShopStubService()
        stub.listSummaryStates = [.content(ShopPreviewData.lists, isStale: false)]
        stub.listStates = [.content(ShopPreviewData.list, isStale: false)]
        stub.estimateStates = [.content(ShopPreviewData.estimate, isStale: false)]
        stub.retailerStates = [.content(ShopPreviewData.retailers, isStale: false)]
        let model = ShopListViewModel(service: stub)
        await model.load()
        #expect(model.state == .content(ShopPreviewData.list, isStale: false))
        #expect(model.estimateState == .content(ShopPreviewData.estimate, isStale: false))
        #expect(model.retailersState == .content(ShopPreviewData.retailers, isStale: false))
        #expect(model.selectedRetailer == .paknsave)
        #expect(model.availableRetailers == ShopPreviewData.retailers)
        #expect(stub.listCallIDs == [ShopPreviewData.listID])
        #expect(model.groupedItems.map(\.aisle) == [.produce, .dairyEggs, .pantry])
    }

    @Test func cachedStaleListIsMarkedAndKept() async {
        let stub = ShopStubService()
        stub.listSummaryStates = [.content(ShopPreviewData.lists, isStale: true)]
        stub.listStates = [.content(ShopPreviewData.list, isStale: true)]
        stub.estimateStates = [.content(ShopPreviewData.estimate, isStale: true)]
        stub.retailerStates = [.content(ShopPreviewData.retailers, isStale: true)]
        let model = ShopListViewModel(service: stub)
        await model.load()
        #expect(model.state == .content(ShopPreviewData.list, isStale: true))
        // Still refreshing as far as anyone knows: nothing has failed.
        #expect(model.refreshFailure == nil)
        #expect(model.estimateState.isStale)
        #expect(model.retailersState.isStale)
    }

    @Test func failedRefreshKeepsTheListUntilARetryLoadsIt() async {
        let stub = ShopStubService()
        let model = await loadedModel(stub)
        let failure = LoadError.api(APIError(code: .internalError, message: "Broke"))
        stub.listStates = [.content(ShopPreviewData.list, isStale: true), .refreshFailed(failure)]
        await model.refresh()
        #expect(model.state.value == ShopPreviewData.list)
        #expect(model.refreshFailure == failure)
        stub.listStates = [.content(ShopPreviewData.list, isStale: false)]
        await model.refresh()
        #expect(model.refreshFailure == nil)
    }

    @Test func aListThatNoLongerExistsGoes() async {
        let stub = ShopStubService()
        let model = await loadedModel(stub)
        stub.listStates = [
            .content(ShopPreviewData.list, isStale: true),
            .error(.api(APIError(code: .notFound, message: "No list")))
        ]
        await model.refresh()
        #expect(model.state == .empty)
        #expect(model.listID == nil)
        #expect(model.refreshFailure == nil)
    }

    @Test func listsThatNoLongerExistShowEmptyState() async {
        let stub = ShopStubService()
        stub.listSummaryStates = [
            .content(ShopPreviewData.lists, isStale: true),
            .error(.api(APIError(code: .notFound, message: "No lists")))
        ]
        let model = ShopListViewModel(service: stub)
        await model.load()
        #expect(model.state == .empty)
        #expect(model.listID == nil)
    }

    @Test func emptyListsShowEmptyState() async {
        let stub = ShopStubService()
        stub.listSummaryStates = [.empty]
        let model = ShopListViewModel(service: stub)
        await model.load()
        #expect(model.state == .empty)
        #expect(model.estimateState == .empty)
    }

    @Test func offlineWithoutCacheShowsOfflineError() async {
        let stub = ShopStubService()
        stub.listSummaryStates = [.error(.offline)]
        let model = ShopListViewModel(service: stub)
        await model.load()
        #expect(model.state == .error(.offline))
    }

    @Test func apiErrorWithoutCacheShowsServerError() async {
        let stub = ShopStubService()
        stub.listSummaryStates = [.error(.api(APIError(code: .internalError, message: "Broke")))]
        let model = ShopListViewModel(service: stub)
        await model.load()
        #expect(model.state == .error(.server("Broke")))
    }

    @Test func estimateAndRetailerErrorsAreExposed() async {
        let stub = ShopStubService()
        stub.listSummaryStates = [.content(ShopPreviewData.lists, isStale: false)]
        stub.listStates = [.content(ShopPreviewData.list, isStale: false)]
        stub.estimateStates = [.error(.offline)]
        stub.retailerStates = [.error(.api(APIError(code: .internalError, message: "Nope")))]
        let model = ShopListViewModel(service: stub)
        await model.load()
        #expect(model.state.value?.id == ShopPreviewData.listID)
        #expect(model.estimateState == .error(.offline))
        #expect(model.retailersState == .error(.server("Nope")))
        #expect(model.availableRetailers == Retailer.allCases)
    }

    @Test func toggleOnlineSavesAndUsesServerItem() async {
        let stub = ShopStubService()
        let model = await loadedModel(stub)
        stub.updateItemHandler = { _, _, body in
            .success(checkedOats(body.checked ?? false))
        }
        await model.toggle(itemID: ShopPreviewData.oatsID)
        #expect(model.state.value?.item(id: ShopPreviewData.oatsID)?.checked == true)
        #expect(model.pendingEdits.isEmpty)
        #expect(stub.updateItemCalls.count == 1)
        #expect(stub.updateItemCalls.first?.body.checked == true)
        #expect(stub.updateItemCalls.first?.listId == ShopPreviewData.listID)
        #expect(stub.updateItemCalls.first?.itemId == ShopPreviewData.oatsID)
        #expect(model.toggleTrigger == 1)
        #expect(model.completionTrigger == 0)
    }

    @Test func toggleFailureRevertsAndShowsError() async {
        let stub = ShopStubService()
        let model = await loadedModel(stub)
        stub.updateItemHandler = { _, _, _ in
            .failure(APIError(code: .validationError, message: "Item changed"))
        }
        await model.toggle(itemID: ShopPreviewData.oatsID)
        #expect(model.state.value?.item(id: ShopPreviewData.oatsID)?.checked == false)
        #expect(model.notice?.kind == .error)
        #expect(model.notice?.message == "Item changed")
    }

    @Test func toggleTickingLastItemTriggersCompletion() async {
        let stub = ShopStubService()
        let onlyOats = ShopListData(
            id: ShopPreviewData.listID,
            title: "Week",
            retailer: .paknsave,
            items: [ShopPreviewData.oats]
        )
        stub.listSummaryStates = [.content(ShopListsData(lists: [onlyOats]), isStale: false)]
        stub.listStates = [.content(onlyOats, isStale: false)]
        stub.estimateStates = [.content(ShopPreviewData.estimate, isStale: false)]
        stub.retailerStates = [.content(ShopPreviewData.retailers, isStale: false)]
        stub.updateItemHandler = { _, _, body in
            .success(checkedOats(body.checked ?? false))
        }
        let model = ShopListViewModel(service: stub)
        await model.load()
        await model.toggle(itemID: ShopPreviewData.oatsID)
        #expect(model.allItemsChecked)
        #expect(model.completionTrigger == 1)
    }

    @Test func offlineToggleAppliesOptimisticallyAndQueuesOutbox() async {
        let stub = ShopStubService()
        let model = await loadedModel(stub)
        stub.updateItemHandler = { _, _, _ in .offline }
        await model.toggle(itemID: ShopPreviewData.oatsID)
        #expect(model.state.value?.item(id: ShopPreviewData.oatsID)?.checked == true)
        #expect(model.pendingEdits[ShopPreviewData.oatsID] == true)
        #expect(model.pendingCount == 1)
        #expect(model.notice?.kind == .warning)
        #expect(stub.pendingOutbox.count == 1)
        #expect(stub.pendingOutbox.first?.path ==
            "/v1/grocery-lists/\(ShopPreviewData.listID)/items/\(ShopPreviewData.oatsID)")
    }

    @Test func refreshKeepsOfflineTickWhileServerStillHasOldState() async throws {
        let stub = ShopStubService()
        let model = await loadedModel(stub)
        stub.updateItemHandler = { _, _, _ in .offline }
        await model.toggle(itemID: ShopPreviewData.oatsID)
        stub.flushHandler = {
            OutboxFlushResult(sent: 0, remaining: 1, stoppedOffline: true)
        }
        stub.listStates = [.content(ShopPreviewData.list, isStale: false)]
        await model.refresh()
        #expect(model.state.value?.item(id: ShopPreviewData.oatsID)?.checked == true)
        #expect(model.pendingCount == 1)
        #expect(model.pendingEdits[ShopPreviewData.oatsID] == true)
        #expect(model.notice?.kind == .warning)
    }

    @Test func flushClearsPendingAndUsesServerState() async {
        let stub = ShopStubService()
        let model = await loadedModel(stub)
        stub.updateItemHandler = { _, _, _ in .offline }
        await model.toggle(itemID: ShopPreviewData.oatsID)
        stub.flushHandler = {
            OutboxFlushResult(sent: 1, remaining: 0, stoppedOffline: false)
        }
        var serverList = ShopPreviewData.list
        serverList.replace(checkedOats(true))
        stub.listStates = [.content(serverList, isStale: false)]
        await model.refresh()
        #expect(model.pendingEdits.isEmpty)
        #expect(model.pendingCount == 0)
        #expect(model.state.value?.item(id: ShopPreviewData.oatsID)?.checked == true)
        #expect(model.notice?.kind == .success)
    }

    @Test func loadMergesPendingOutboxEditOverCachedList() async {
        let stub = ShopStubService()
        stub.pendingOutbox = [
            OutboxItem(
                id: "pending-1",
                method: "PATCH",
                path: "/v1/grocery-lists/\(ShopPreviewData.listID)/items/\(ShopPreviewData.oatsID)",
                body: try? JSONEncoder().encode(GroceryItemUpdateBody(version: 1, checked: true))
            )
        ]
        stub.listSummaryStates = [.content(ShopPreviewData.lists, isStale: true)]
        stub.listStates = [.content(ShopPreviewData.list, isStale: true)]
        stub.estimateStates = [.content(ShopPreviewData.estimate, isStale: true)]
        stub.retailerStates = [.content(ShopPreviewData.retailers, isStale: true)]
        stub.flushHandler = {
            OutboxFlushResult(sent: 0, remaining: 1, stoppedOffline: true)
        }
        let model = ShopListViewModel(service: stub)
        await model.load()
        #expect(model.state.value?.item(id: ShopPreviewData.oatsID)?.checked == true)
        #expect(model.pendingCount == 1)
    }

    @Test func outboxReadFailureKeepsPendingEditsOnRefresh() async {
        let stub = ShopStubService()
        let model = await loadedModel(stub)
        stub.updateItemHandler = { _, _, _ in .offline }
        await model.toggle(itemID: ShopPreviewData.oatsID)
        stub.pendingOutboxReadError = ShopStubError.outboxReadFailed
        stub.flushHandler = {
            OutboxFlushResult(sent: 0, remaining: 0, stoppedOffline: false)
        }
        stub.listStates = [.content(ShopPreviewData.list, isStale: false)]
        await model.refresh()
        #expect(model.state.value?.item(id: ShopPreviewData.oatsID)?.checked == true)
        #expect(model.pendingEdits[ShopPreviewData.oatsID] == true)
        #expect(model.pendingCount == 1)
    }

    private func loadedModel(_ stub: ShopStubService) async -> ShopListViewModel {
        stub.listSummaryStates = [.content(ShopPreviewData.lists, isStale: false)]
        stub.listStates = [.content(ShopPreviewData.list, isStale: false)]
        stub.estimateStates = [.content(ShopPreviewData.estimate, isStale: false)]
        stub.retailerStates = [.content(ShopPreviewData.retailers, isStale: false)]
        let model = ShopListViewModel(service: stub)
        await model.load()
        return model
    }
}

func checkedOats(_ checked: Bool) -> ShopItem {
    ShopItem(
        id: ShopPreviewData.oatsID,
        name: "Rolled oats",
        quantity: 500,
        unit: .gram,
        aisle: .pantry,
        estimate: ShopPreviewData.oats.estimate,
        checked: checked
    )
}
