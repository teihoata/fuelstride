import Foundation
import FuelstrideKit
import Testing
@testable import Fuelstride

@MainActor
@Suite struct ShopListActionsTests {
    @Test func changeRetailerUpdatesListAndSearchLinks() async {
        let stub = ShopStubService()
        let model = await loadedModel(stub)
        var updated = ShopPreviewData.list
        updated.retailer = .newWorld
        stub.updateListHandler = { _, body in
            #expect(body.retailer == .newWorld)
            return .success(updated)
        }
        await model.changeRetailer(.newWorld)
        #expect(model.selectedRetailer == .newWorld)
        #expect(model.state.value?.retailer == .newWorld)
        #expect(model.retailerDisplayName == "New World")
        // No toast: the chosen chip and the new total say it, and a stuck one hid the list.
        #expect(model.notice == nil)
        #expect(stub.updateListCalls.count == 1)
        let url = model.searchURL(for: ShopPreviewData.oats)
        #expect(url?.absoluteString.contains("newworld.co.nz") == true)
    }

    @Test func changeRetailerOfflineReverts() async {
        let stub = ShopStubService()
        let model = await loadedModel(stub)
        stub.updateListHandler = { _, _ in .offline }
        await model.changeRetailer(.newWorld)
        #expect(model.selectedRetailer == .paknsave)
        #expect(model.state.value?.retailer == .paknsave)
        #expect(model.notice?.kind == .warning)
    }

    @Test func changeRetailerFailureReverts() async {
        let stub = ShopStubService()
        let model = await loadedModel(stub)
        stub.updateListHandler = { _, _ in
            .failure(APIError(code: .validationError, message: "Not supported"))
        }
        await model.changeRetailer(.other)
        #expect(model.selectedRetailer == .paknsave)
        #expect(model.notice?.kind == .error)
        #expect(model.notice?.message == "Not supported")
    }

    @Test func alreadyHaveAddsToPantryAndTicksItem() async {
        let stub = ShopStubService()
        let model = await loadedModel(stub)
        let pantryItem = ShopPantryItem(
            id: "pantry-new",
            name: "Rolled oats",
            quantity: 500,
            unit: .gram,
            expiresOn: nil
        )
        stub.createPantryHandler = { _ in .success(pantryItem) }
        stub.updateItemHandler = { _, _, body in
            .success(checkedOats(body.checked ?? false))
        }
        await model.alreadyHave(itemID: ShopPreviewData.oatsID)
        #expect(stub.createPantryCalls.count == 1)
        #expect(stub.createPantryCalls.first?.name == "Rolled oats")
        #expect(stub.createPantryCalls.first?.quantity == 500)
        #expect(stub.createPantryCalls.first?.unit == .gram)
        #expect(stub.updateItemCalls.first?.body.checked == true)
        #expect(model.state.value?.item(id: ShopPreviewData.oatsID)?.checked == true)
        #expect(model.notice?.kind == .success)
    }

    @Test func alreadyHaveOfflineDoesNotTickItem() async {
        let stub = ShopStubService()
        let model = await loadedModel(stub)
        stub.createPantryHandler = { _ in .offline }
        await model.alreadyHave(itemID: ShopPreviewData.oatsID)
        #expect(stub.createPantryCalls.count == 1)
        #expect(stub.updateItemCalls.isEmpty)
        #expect(model.state.value?.item(id: ShopPreviewData.oatsID)?.checked == false)
        #expect(model.notice?.kind == .warning)
    }

    @Test func alreadyHaveOfflineTickKeepsPantryConfirmation() async {
        let stub = ShopStubService()
        let model = await loadedModel(stub)
        let pantryItem = ShopPantryItem(
            id: "pantry-new",
            name: "Rolled oats",
            quantity: 500,
            unit: .gram,
            expiresOn: nil
        )
        stub.createPantryHandler = { _ in .success(pantryItem) }
        stub.updateItemHandler = { _, _, _ in .offline }
        await model.alreadyHave(itemID: ShopPreviewData.oatsID)
        #expect(stub.createPantryCalls.count == 1)
        #expect(stub.updateItemCalls.first?.body.checked == true)
        #expect(model.state.value?.item(id: ShopPreviewData.oatsID)?.checked == true)
        #expect(model.notice?.title == "Added Rolled oats to your pantry")
        #expect(model.notice?.kind == .warning)
        #expect(model.notice?.message?.contains("sync") == true)
    }

    @Test func alreadyHaveFailureShowsError() async {
        let stub = ShopStubService()
        let model = await loadedModel(stub)
        stub.createPantryHandler = { _ in
            .failure(APIError(code: .internalError, message: "Try later"))
        }
        await model.alreadyHave(itemID: ShopPreviewData.oatsID)
        #expect(model.notice?.kind == .error)
        #expect(model.notice?.message == "Try later")
    }

    @Test func copyAndDismissNotice() async {
        let stub = ShopStubService()
        let model = await loadedModel(stub)
        model.noteCopied()
        #expect(model.notice?.title == "List copied")
        model.dismissNotice()
        #expect(model.notice == nil)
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
