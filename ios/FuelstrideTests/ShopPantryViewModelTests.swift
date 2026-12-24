import Foundation
import FuelstrideKit
import Testing
@testable import Fuelstride

@MainActor
@Suite struct ShopPantryViewModelTests {
    @Test func aPantryThatNoLongerExistsGoes() async {
        let stub = ShopStubService()
        stub.pantryStates = [
            .content(ShopPreviewData.pantryItems, isStale: true),
            .error(.api(APIError(code: .notFound, message: "No pantry")))
        ]
        let model = ShopPantryViewModel(service: stub)
        await model.load()
        #expect(model.state == .empty)
    }

    @Test func startsLoading() {
        let model = ShopPantryViewModel(service: ShopStubService())
        #expect(model.state == .loading)
    }

    @Test func loadContentEmptyAndStaleStates() async {
        let stub = ShopStubService()
        stub.pantryStates = [.content(ShopPreviewData.pantryItems, isStale: false)]
        let model = ShopPantryViewModel(service: stub)
        await model.load()
        #expect(model.state == .content(ShopPreviewData.pantryItems, isStale: false))
        #expect(model.items.count == 2)

        stub.pantryStates = [.content(ShopPreviewData.pantryItems, isStale: true)]
        await model.load()
        #expect(model.state.isStale)

        stub.pantryStates = [.empty]
        let emptyModel = ShopPantryViewModel(service: stub)
        await emptyModel.load()
        #expect(emptyModel.state == .empty)
    }

    @Test func loadErrorsCoverOfflineAndServer() async {
        let stub = ShopStubService()
        stub.pantryStates = [.error(.offline)]
        let offlineModel = ShopPantryViewModel(service: stub)
        await offlineModel.load()
        #expect(offlineModel.state == .error(.offline))

        stub.pantryStates = [.error(.api(APIError(code: .internalError, message: "Broke")))]
        let errorModel = ShopPantryViewModel(service: stub)
        await errorModel.load()
        #expect(errorModel.state == .error(.server("Broke")))
    }

    @Test func addValidatesFields() async {
        let stub = ShopStubService()
        let model = ShopPantryViewModel(service: stub, state: .empty)
        let missingName = await model.add(
            name: "  ",
            quantityText: "1",
            unit: .gram,
            expiresOn: nil
        )
        #expect(!missingName)
        #expect(model.formError == "Enter a name for the pantry item.")

        let badQuantity = await model.add(
            name: "Oats",
            quantityText: "lots",
            unit: .gram,
            expiresOn: nil
        )
        #expect(!badQuantity)
        #expect(model.formError == "Enter a quantity of zero or more.")

        let badDate = await model.add(
            name: "Oats",
            quantityText: "1",
            unit: .gram,
            expiresOn: "2027-13-40"
        )
        #expect(!badDate)
        #expect(model.formError == "Enter the expiry date as YYYY-MM-DD.")
        #expect(stub.createPantryCalls.isEmpty)
    }

    @Test func addSuccessAppendsAndShowsNotice() async {
        let stub = ShopStubService()
        let item = ShopPantryItem(
            id: "pantry-new",
            name: "Rolled oats",
            quantity: 750,
            unit: .gram,
            expiresOn: "2027-03-01"
        )
        stub.createPantryHandler = { _ in .success(item) }
        let model = ShopPantryViewModel(service: stub, state: .empty)
        let added = await model.add(
            name: " Rolled oats ",
            quantityText: "750",
            unit: .gram,
            expiresOn: "2027-03-01"
        )
        #expect(added)
        #expect(model.state == .content([item], isStale: false))
        #expect(model.notice?.kind == .success)
        #expect(stub.createPantryCalls.first?.name == "Rolled oats")
        #expect(stub.createPantryCalls.first?.quantity == 750)
        #expect(stub.createPantryCalls.first?.expiresOn == "2027-03-01")
    }

    @Test func addOfflineAndFailureKeepState() async {
        let stub = ShopStubService()
        let model = ShopPantryViewModel(service: stub, state: .content(ShopPreviewData.pantryItems, isStale: false))
        stub.createPantryHandler = { _ in .offline }
        let offlineResult = await model.add(name: "Oats", quantityText: "1", unit: .gram, expiresOn: nil)
        #expect(!offlineResult)
        #expect(model.state == .content(ShopPreviewData.pantryItems, isStale: false))
        #expect(model.notice?.kind == .warning)

        stub.createPantryHandler = { _ in
            .failure(APIError(code: .validationError, message: "Bad item"))
        }
        let failureResult = await model.add(name: "Oats", quantityText: "1", unit: .gram, expiresOn: nil)
        #expect(!failureResult)
        #expect(model.notice?.kind == .error)
        #expect(model.notice?.message == "Bad item")
    }

    @Test func updateReplacesItem() async {
        let stub = ShopStubService()
        let original = ShopPreviewData.pantryItems[0]
        let updated = ShopPantryItem(
            id: original.id,
            name: "Rolled oats",
            quantity: 500,
            unit: .gram,
            expiresOn: original.expiresOn
        )
        stub.updatePantryHandler = { _, _ in .success(updated) }
        let model = ShopPantryViewModel(
            service: stub,
            state: .content(ShopPreviewData.pantryItems, isStale: false)
        )
        let saved = await model.update(
            id: original.id,
            name: "Rolled oats",
            quantityText: "500",
            unit: .gram,
            expiresOn: original.expiresOn
        )
        #expect(saved)
        #expect(model.state.value?.first?.quantity == 500)
        #expect(stub.updatePantryCalls.first?.id == original.id)
        #expect(stub.updatePantryCalls.first?.body.quantity == 500)
        #expect(model.notice?.kind == .success)
    }

    @Test func updateOfflineAndFailureKeepState() async {
        let stub = ShopStubService()
        let model = ShopPantryViewModel(
            service: stub,
            state: .content(ShopPreviewData.pantryItems, isStale: false)
        )
        stub.updatePantryHandler = { _, _ in .offline }
        let offlineResult = await model.update(
            id: ShopPreviewData.pantryItems[0].id,
            name: "Oats",
            quantityText: "1",
            unit: .gram,
            expiresOn: nil
        )
        #expect(!offlineResult)
        #expect(model.notice?.kind == .warning)
        #expect(model.state.value?.first?.quantity == 750)

        stub.updatePantryHandler = { _, _ in
            .failure(APIError(code: .notFound, message: "Gone"))
        }
        let failureResult = await model.update(
            id: ShopPreviewData.pantryItems[0].id,
            name: "Oats",
            quantityText: "1",
            unit: .gram,
            expiresOn: nil
        )
        #expect(!failureResult)
        #expect(model.notice?.kind == .error)
        #expect(model.notice?.message == "Gone")
    }

    @Test func removeUpdatesStateAndHandlesErrors() async {
        let stub = ShopStubService()
        let model = ShopPantryViewModel(
            service: stub,
            state: .content(ShopPreviewData.pantryItems, isStale: false)
        )
        stub.deletePantryHandler = { _ in .offline }
        let offlineResult = await model.remove(id: ShopPreviewData.pantryItems[0].id)
        #expect(!offlineResult)
        #expect(model.notice?.kind == .warning)
        #expect(model.items.count == 2)

        stub.deletePantryHandler = { _ in
            .failure(APIError(code: .internalError, message: "Nope"))
        }
        let failureResult = await model.remove(id: ShopPreviewData.pantryItems[0].id)
        #expect(!failureResult)
        #expect(model.notice?.kind == .error)

        stub.deletePantryHandler = { _ in .success(true) }
        let removed = await model.remove(id: ShopPreviewData.pantryItems[0].id)
        #expect(removed)
        #expect(model.items.count == 1)
        let removedLast = await model.remove(id: ShopPreviewData.pantryItems[1].id)
        #expect(removedLast)
        #expect(model.state == .empty)
    }

    @Test func formErrorAndNoticeCanBeCleared() async {
        let stub = ShopStubService()
        let model = ShopPantryViewModel(service: stub, state: .empty)
        _ = await model.add(name: "", quantityText: "1", unit: .gram, expiresOn: nil)
        #expect(model.formError != nil)
        model.clearFormError()
        #expect(model.formError == nil)
        stub.deletePantryHandler = { _ in .success(true) }
        _ = await model.remove(id: "anything")
        #expect(model.notice != nil)
        model.dismissNotice()
        #expect(model.notice == nil)
    }
}
