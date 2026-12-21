import Foundation
import FuelstrideKit
import Testing
@testable import Fuelstride

@MainActor
@Suite struct ShopPriceBookViewModelTests {
    @Test func startsEmpty() {
        let model = ShopPriceBookViewModel(service: ShopStubService())
        #expect(model.state == .empty)
        #expect(model.savedPrices.isEmpty)
    }

    @Test func draftValidatesNamePriceAndPack() {
        var draft = ShopPriceDraft()
        #expect(throws: ShopDraftError.self) {
            try draft.makeBody()
        }
        draft.name = "Rolled oats"
        #expect(throws: ShopDraftError.self) {
            try draft.makeBody()
        }
        draft.priceText = "$4.50"
        draft.packSizeText = "0"
        #expect(throws: ShopDraftError.self) {
            try draft.makeBody()
        }
    }

    @Test func draftParsesDollarsAndComputesUnitPrice() throws {
        var draft = ShopPriceDraft()
        draft.name = "Rolled oats"
        draft.brand = "Harraways"
        draft.retailer = .newWorld
        draft.storeName = "New World Victoria Park"
        draft.priceText = "5.49"
        draft.packSizeText = "1000"
        draft.selectPackUnit(.gram)
        draft.unitPriceBasis = .kg
        draft.memberPriceText = "4,99"
        draft.isSpecial = true
        let body = try draft.makeBody()
        #expect(body.name == "Rolled oats")
        #expect(body.brand == "Harraways")
        #expect(body.retailer == .newWorld)
        #expect(body.packSize == 1000)
        #expect(body.packUnit == "g")
        #expect(body.priceCents == 549)
        #expect(body.unitPriceCents == 549)
        #expect(body.unitPriceBasis == .kg)
        #expect(body.memberPriceCents == 499)
        #expect(body.isSpecial)
        #expect(draft.unitPricePreview == "$5.49 per kg")
    }

    @Test func unitPriceBasesForMillilitresAndEach() {
        let perLitre = ShopUnitPrice.calculate(
            priceCents: 420,
            packSize: 2,
            packUnit: "L",
            preferredBasis: .litre
        )
        #expect(perLitre == ShopUnitPriceResult(cents: 210, basis: .litre))
        let per100ml = ShopUnitPrice.calculate(
            priceCents: 420,
            packSize: 2_000,
            packUnit: "ml",
            preferredBasis: .oneHundredMillilitres
        )
        #expect(per100ml == ShopUnitPriceResult(cents: 21, basis: .oneHundredMillilitres))
        let perEach = ShopUnitPrice.calculate(
            priceCents: 600,
            packSize: 6,
            packUnit: "each",
            preferredBasis: .each
        )
        #expect(perEach == ShopUnitPriceResult(cents: 100, basis: .each))
        let mismatch = ShopUnitPrice.calculate(
            priceCents: 600,
            packSize: 6,
            packUnit: "each",
            preferredBasis: .kg
        )
        #expect(mismatch == nil)
        let unknown = ShopUnitPrice.calculate(priceCents: 100, packSize: 1, packUnit: "bunch")
        #expect(unknown == nil)
    }

    @Test func changingPackUnitResetsIncompatibleBasis() {
        var draft = ShopPriceDraft()
        draft.unitPriceBasis = .kg
        draft.selectPackUnit(.millilitre)
        #expect(draft.unitPriceBasis == .litre)
        draft.unitPriceBasis = .oneHundredMillilitres
        draft.selectPackUnit(.each)
        #expect(draft.unitPriceBasis == .each)
    }

    @Test func saveValidationKeepsEmptyState() async {
        let stub = ShopStubService()
        let model = ShopPriceBookViewModel(service: stub)
        let saved = await model.save(ShopPriceDraft())
        #expect(!saved)
        #expect(model.formError == "Enter a name for the item.")
        #expect(model.state == .empty)
        #expect(stub.createPriceCalls.isEmpty)
    }

    @Test func saveSuccessAddsSavedPrice() async {
        let stub = ShopStubService()
        stub.createPriceHandler = { body in
            .success(ShopSavedPrice(
                id: "price-new",
                name: body.name,
                brand: body.brand,
                retailer: body.retailer,
                packSize: body.packSize,
                packUnit: body.packUnit,
                priceCents: body.priceCents,
                observedAt: "2026-12-20T03:00:00Z"
            ))
        }
        let model = ShopPriceBookViewModel(service: stub)
        let draft = validDraft()
        let saved = await model.save(draft)
        #expect(saved)
        #expect(model.savedPrices.count == 1)
        #expect(model.savedPrices.first?.name == "Rolled oats")
        #expect(model.state == .content(model.savedPrices, isStale: false))
        #expect(model.notice?.kind == .success)
        #expect(stub.createPriceCalls.first?.unitPriceCents == 549)
        model.dismissNotice()
        #expect(model.notice == nil)
        model.clearFormError()
        #expect(model.formError == nil)
    }

    @Test func saveOfflineAndFailureKeepExistingPrices() async {
        let stub = ShopStubService()
        let existing = ShopPreviewData.savedPrice
        let model = ShopPriceBookViewModel(
            service: stub,
            state: .content([existing], isStale: false)
        )
        stub.createPriceHandler = { _ in .offline }
        let offlineResult = await model.save(validDraft())
        #expect(!offlineResult)
        #expect(model.state == .content([existing], isStale: false))
        #expect(model.notice?.kind == .warning)

        stub.createPriceHandler = { _ in
            .failure(APIError(code: .validationError, message: "Bad price"))
        }
        let failureResult = await model.save(validDraft())
        #expect(!failureResult)
        #expect(model.state == .content([existing], isStale: false))
        #expect(model.notice?.kind == .error)
        #expect(model.notice?.message == "Bad price")
    }

    private func validDraft() -> ShopPriceDraft {
        var draft = ShopPriceDraft()
        draft.name = "Rolled oats"
        draft.priceText = "5.49"
        draft.packSizeText = "1000"
        draft.packUnit = .gram
        draft.unitPriceBasis = .kg
        return draft
    }
}
