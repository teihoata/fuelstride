import Foundation
import FuelstrideKit
import Testing
@testable import Fuelstride

@MainActor
@Suite struct ShopReceiptViewModelTests {
    @Test func startsIdle() {
        let model = ShopReceiptViewModel(service: ShopStubService())
        #expect(model.state == .idle)
        #expect(model.lines.isEmpty)
        #expect(model.includedCount == 0)
    }

    @Test func submitShowsProcessingThenReview() async {
        let stub = ShopStubService()
        let gate = TestGate()
        stub.scanReceiptHandler = { _ in
            await gate.wait()
            return .success(ShopReceiptSubmission(jobId: "job-1"))
        }
        stub.receiptJobHandler = { _ in
            .success(ShopReceiptJob(status: .succeeded, lines: ShopPreviewData.receiptLines))
        }
        let model = ShopReceiptViewModel(service: stub, pollIntervalNanos: 0)
        let png = Data([0x89, 0x50, 0x4E, 0x47, 0x0D, 0x0A, 0x1A, 0x0A])
        let task = Task { await model.submitPrepared(data: png, mediaType: .png) }
        await waitUntil { !stub.scanReceiptCalls.isEmpty }
        #expect(model.state == .processing)
        await gate.open()
        await task.value
        #expect(model.state == .review(ShopPreviewData.receiptLines))
        #expect(stub.scanReceiptCalls.count == 1)
        #expect(stub.scanReceiptCalls.first?.mediaType == .png)
        #expect(stub.scanReceiptCalls.first?.imageBase64 == png.base64EncodedString())
        #expect(stub.receiptJobIDs == ["job-1"])
        #expect(model.includedCount == 2)
    }

    @Test func submitImagePreparesPngAndConvertsOrRejects() async {
        let stub = ShopStubService()
        stub.scanReceiptHandler = { _ in .success(ShopReceiptSubmission(jobId: "job-2")) }
        stub.receiptJobHandler = { _ in .success(ShopReceiptJob(status: .succeeded, lines: [])) }
        let model = ShopReceiptViewModel(service: stub, pollIntervalNanos: 0)
        let png = Data([0x89, 0x50, 0x4E, 0x47, 0x0D, 0x0A, 0x1A, 0x0A])
        await model.submitImage(png)
        #expect(model.state == .empty)
        await model.submitImage(Data("not an image".utf8))
        #expect(model.state == .error(.message("That photo couldn't be read. Choose another one.")))
    }

    @Test func submitRejectsEmptyAndOversizedPhotos() async {
        let stub = ShopStubService()
        let model = ShopReceiptViewModel(service: stub)
        await model.submitPrepared(data: Data(), mediaType: .jpeg)
        #expect(model.state == .error(.message("Choose a receipt photo first.")))
        let large = Data(count: ShopReceiptImage.maxBytes + 1)
        await model.submitPrepared(data: large, mediaType: .jpeg)
        #expect(model.state == .error(.message("That photo is too large. Choose one under 8 MB.")))
        #expect(stub.scanReceiptCalls.isEmpty)
    }

    @Test func scanOfflineAndFailureShowErrors() async {
        let stub = ShopStubService()
        let model = ShopReceiptViewModel(service: stub, pollIntervalNanos: 0)
        stub.scanReceiptHandler = { _ in .offline }
        await model.submitPrepared(data: Data([1]), mediaType: .jpeg)
        #expect(model.state == .error(.offline))

        stub.scanReceiptHandler = { _ in
            .failure(APIError(code: .unsupportedMediaType, message: "Use JPEG"))
        }
        await model.submitPrepared(data: Data([1]), mediaType: .jpeg)
        #expect(model.state == .error(.message("Use JPEG")))

        stub.scanReceiptHandler = { _ in
            .failure(APIError(code: .featureUnavailable, message: "Receipt reading is not available."))
        }
        await model.submitPrepared(data: Data([1]), mediaType: .jpeg)
        #expect(model.state == .error(.unavailable))
        #expect(ShopReceiptFailure.unavailable.title == "No AI connected yet")
        #expect(ShopReceiptFailure.unavailable.message.contains("Gemini or Claude key"))
    }

    @Test func jobFailureAndOfflineShowErrors() async {
        let stub = ShopStubService()
        let model = ShopReceiptViewModel(service: stub, pollIntervalNanos: 0)
        stub.scanReceiptHandler = { _ in .success(ShopReceiptSubmission(jobId: "job-3")) }
        stub.receiptJobHandler = { _ in
            .success(ShopReceiptJob(status: .failed, lines: [], errorMessage: "Not legible"))
        }
        await model.submitPrepared(data: Data([1]), mediaType: .jpeg)
        #expect(model.state == .error(.message("Not legible")))

        stub.receiptJobHandler = { _ in
            .success(ShopReceiptJob(
                status: .failed,
                lines: [],
                errorMessage: "Receipt reading is not available.",
                errorCode: .featureUnavailable
            ))
        }
        await model.submitPrepared(data: Data([1]), mediaType: .jpeg)
        #expect(model.state == .error(.unavailable))

        stub.receiptJobHandler = { _ in .offline }
        await model.submitPrepared(data: Data([1]), mediaType: .jpeg)
        #expect(model.state == .error(.offline))

        stub.receiptJobHandler = { _ in
            .failure(APIError(code: .internalError, message: "Job missing"))
        }
        await model.submitPrepared(data: Data([1]), mediaType: .jpeg)
        #expect(model.state == .error(.message("Job missing")))
    }

    @Test func pollsUntilSucceededAndTimesOut() async {
        let stub = ShopStubService()
        let model = ShopReceiptViewModel(service: stub, pollIntervalNanos: 0, maxPolls: 3)
        stub.scanReceiptHandler = { _ in .success(ShopReceiptSubmission(jobId: "job-4")) }
        stub.receiptJobHandler = { _ in
            .success(ShopReceiptJob(status: .queued, lines: []))
        }
        await model.submitPrepared(data: Data([1]), mediaType: .jpeg)
        #expect(stub.receiptJobIDs.count == 3)
        #expect(model.state == .error(.message("The receipt is taking too long to read. Try again.")))

        let runningStub = ShopStubService()
        let runningModel = ShopReceiptViewModel(service: runningStub, pollIntervalNanos: 0, maxPolls: 2)
        runningStub.scanReceiptHandler = { _ in .success(ShopReceiptSubmission(jobId: "job-5")) }
        runningStub.receiptJobHandler = { _ in
            .success(ShopReceiptJob(status: .running, lines: []))
        }
        await runningModel.submitPrepared(data: Data([1]), mediaType: .jpeg)
        #expect(runningModel.state == .error(.message("The receipt is taking too long to read. Try again.")))
    }

    @Test func reviewEditsToggleRemoveAndUpdateUnitPrice() {
        let model = ShopReceiptViewModel(
            service: ShopStubService(),
            state: .review(ShopPreviewData.receiptLines)
        )
        model.toggleLine(id: ShopPreviewData.receiptLines[0].id)
        #expect(model.lines.first?.isIncluded == false)
        #expect(model.includedCount == 1)
        model.updateLine(ShopReceiptLineUpdate(
            id: ShopPreviewData.receiptLines[0].id,
            name: "Oats 1 kg",
            priceCents: 600,
            packSize: 500,
            packUnit: "g",
            retailer: .paknsave,
            isSpecial: true
        ))
        let updated = model.lines.first
        #expect(updated?.name == "Oats 1 kg")
        #expect(updated?.priceCents == 600)
        #expect(updated?.packSize == 500)
        #expect(updated?.retailer == .paknsave)
        #expect(updated?.isSpecial == true)
        #expect(updated?.unitPriceCents == 1200)
        #expect(updated?.unitPriceBasis == .kg)
        model.removeLine(id: ShopPreviewData.receiptLines[1].id)
        #expect(model.lines.count == 1)
        model.removeLine(id: ShopPreviewData.receiptLines[0].id)
        #expect(model.state == .empty)
    }

    @Test func reportPhotoReadFailureAndReset() {
        let model = ShopReceiptViewModel(
            service: ShopStubService(),
            state: .review(ShopPreviewData.receiptLines)
        )
        model.reportPhotoReadFailure()
        #expect(model.state == .error(.message("That photo couldn't be read. Choose another one.")))
        model.reset()
        #expect(model.state == .idle)
        #expect(model.notice == nil)
    }

    @Test func saveWithoutIncludedLinesOrInvalidLinesWarns() async {
        var skipped = ShopPreviewData.receiptLines
        skipped[0].isIncluded = false
        skipped[1].isIncluded = false
        let stub = ShopStubService()
        let model = ShopReceiptViewModel(service: stub, state: .review(skipped))
        await model.save()
        #expect(model.notice?.kind == .warning)
        #expect(stub.createPriceCalls.isEmpty)

        var invalid = ShopPreviewData.receiptLines
        invalid[0].name = "   "
        let invalidModel = ShopReceiptViewModel(service: stub, state: .review(invalid))
        await invalidModel.save()
        #expect(invalidModel.notice?.kind == .error)
        #expect(stub.createPriceCalls.isEmpty)
    }

    @Test func saveSuccessSavesIncludedLines() async {
        let stub = ShopStubService()
        stub.createPriceHandler = { body in
            .success(ShopSavedPrice(
                id: body.name,
                name: body.name,
                brand: body.brand,
                retailer: body.retailer,
                packSize: body.packSize,
                packUnit: body.packUnit,
                priceCents: body.priceCents,
                observedAt: nil
            ))
        }
        var lines = ShopPreviewData.receiptLines
        lines[1].isIncluded = false
        let model = ShopReceiptViewModel(service: stub, state: .review(lines))
        await model.save()
        #expect(model.state == .saved(count: 1))
        #expect(model.notice?.kind == .success)
        #expect(stub.createPriceCalls.count == 1)
        #expect(stub.createPriceCalls.first?.name == "Rolled oats")
    }

    @Test func savePartialFailureKeepsRemainingLines() async {
        let stub = ShopStubService()
        stub.createPriceHandler = { body in
            if stub.createPriceCalls.count == 1 {
                return .success(ShopSavedPrice(
                    id: "saved-1",
                    name: body.name,
                    brand: body.brand,
                    retailer: body.retailer,
                    packSize: body.packSize,
                    packUnit: body.packUnit,
                    priceCents: body.priceCents,
                    observedAt: nil
                ))
            }
            return .failure(APIError(code: .validationError, message: "Bad line"))
        }
        let model = ShopReceiptViewModel(
            service: stub,
            state: .review(ShopPreviewData.receiptLines)
        )
        await model.save()
        #expect(model.lines.count == 1)
        #expect(model.lines.first?.id == ShopPreviewData.receiptLines[1].id)
        #expect(model.notice?.kind == .error)
        #expect(model.notice?.message?.contains("1 saved") == true)
    }

    @Test func saveOfflineKeepsAllLines() async {
        let stub = ShopStubService()
        stub.createPriceHandler = { _ in .offline }
        let model = ShopReceiptViewModel(
            service: stub,
            state: .review(ShopPreviewData.receiptLines)
        )
        await model.save()
        #expect(model.lines == ShopPreviewData.receiptLines)
        #expect(model.notice?.kind == .warning)
    }

    @Test func dismissNoticeClearsNotice() {
        let model = ShopReceiptViewModel(service: ShopStubService())
        model.notice = ShopNotice(kind: .info, title: "Hi")
        model.dismissNotice()
        #expect(model.notice == nil)
    }

    private func waitUntil(_ condition: () -> Bool) async {
        for _ in 0..<100 {
            if condition() {
                return
            }
            await Task.yield()
        }
    }
}

actor TestGate {
    private var continuation: CheckedContinuation<Void, Never>?
    private var opened = false

    func wait() async {
        if opened { return }
        await withCheckedContinuation { continuation in
            self.continuation = continuation
        }
    }

    func open() {
        opened = true
        continuation?.resume()
        continuation = nil
    }
}
