import Foundation
import FuelstrideKit
import Observation

/// The receipt scanning flow: choose a photo, wait for the job, review and
/// correct the lines, then save them as prices.
@MainActor
@Observable
final class ShopReceiptViewModel {
    enum State: Equatable {
        case idle
        case processing
        case review([ShopReceiptLine])
        case empty
        case saved(count: Int)
        case error(ShopReceiptFailure)
    }

    @ObservationIgnored private let service: any ShopService
    @ObservationIgnored private let pollIntervalNanos: UInt64
    @ObservationIgnored private let maxPolls: Int

    private(set) var state: State
    private(set) var isSaving = false
    var notice: ShopNotice?

    init(
        service: any ShopService,
        state: State = .idle,
        pollIntervalNanos: UInt64 = 1_000_000_000,
        maxPolls: Int = 20
    ) {
        self.service = service
        self.state = state
        self.pollIntervalNanos = pollIntervalNanos
        self.maxPolls = maxPolls
    }

    var lines: [ShopReceiptLine] {
        if case .review(let lines) = state {
            return lines
        }
        return []
    }

    var includedCount: Int {
        lines.filter(\.isIncluded).count
    }

    func submitImage(_ data: Data) async {
        guard let prepared = ShopReceiptImage.prepare(data) else {
            state = .error(.message("That photo couldn't be read. Choose another one."))
            return
        }
        await submitPrepared(data: prepared.data, mediaType: prepared.mediaType)
    }

    func submitPrepared(data: Data, mediaType: ReceiptMediaType) async {
        guard !data.isEmpty else {
            state = .error(.message("Choose a receipt photo first."))
            return
        }
        guard data.count <= ShopReceiptImage.maxBytes else {
            state = .error(.message("That photo is too large. Choose one under 8 MB."))
            return
        }
        state = .processing
        notice = nil
        let body = ReceiptScanBody(
            imageBase64: data.base64EncodedString(),
            mediaType: mediaType
        )
        let scanResult = await service.scanReceipt(body)
        let jobID: String
        switch scanResult {
        case .success(let submission):
            jobID = submission.jobId
        case .offline:
            state = .error(.offline)
            return
        case .failure(let error):
            state = .error(error.code == .featureUnavailable ? .unavailable : .message(error.message))
            return
        }
        await poll(jobID: jobID)
    }

    func reset() {
        state = .idle
        notice = nil
        isSaving = false
    }

    func reportPhotoReadFailure() {
        state = .error(.message("That photo couldn't be read. Choose another one."))
    }

    func toggleLine(id: String) {
        updateLines { lines in
            guard let index = lines.firstIndex(where: { $0.id == id }) else { return }
            lines[index].isIncluded.toggle()
        }
    }

    func removeLine(id: String) {
        updateLines { lines in
            lines.removeAll { $0.id == id }
        }
        if case .review(let lines) = state, lines.isEmpty {
            state = .empty
        }
    }

    func replaceLine(_ line: ShopReceiptLine) {
        updateLines { lines in
            guard let index = lines.firstIndex(where: { $0.id == line.id }) else { return }
            lines[index] = line
        }
    }

    func updateLine(_ update: ShopReceiptLineUpdate) {
        updateLines { lines in
            guard let index = lines.firstIndex(where: { $0.id == update.id }) else { return }
            var line = lines[index]
            line.name = update.name
            if update.priceCents > 0 {
                line.priceCents = update.priceCents
            }
            if update.packSize > 0 {
                line.packSize = update.packSize
            }
            line.packUnit = update.packUnit
            line.retailer = update.retailer
            line.isSpecial = update.isSpecial
            if let computed = ShopUnitPrice.calculate(
                priceCents: line.priceCents,
                packSize: line.packSize,
                packUnit: line.packUnit,
                preferredBasis: line.unitPriceBasis
            ) {
                line.unitPriceCents = computed.cents
                line.unitPriceBasis = computed.basis
            } else if let computed = ShopUnitPrice.calculate(
                priceCents: line.priceCents,
                packSize: line.packSize,
                packUnit: line.packUnit
            ) {
                line.unitPriceCents = computed.cents
                line.unitPriceBasis = computed.basis
            }
            lines[index] = line
        }
    }

    func save() async {
        guard case .review(let lines) = state else { return }
        let included = lines.filter(\.isIncluded)
        guard !included.isEmpty else {
            notice = ShopNotice(kind: .warning, title: "Select at least one line to save.")
            return
        }
        guard included.allSatisfy(\.isValid) else {
            notice = ShopNotice(
                kind: .error,
                title: "Check the highlighted lines",
                message: "Each saved line needs a name, a price and a pack size."
            )
            return
        }
        isSaving = true
        defer { isSaving = false }
        var savedCount = 0
        var remaining = lines
        var failure: ShopNotice?
        for line in included {
            let result = await service.createPrice(line.makeCreateBody())
            switch result {
            case .success:
                savedCount += 1
                remaining.removeAll { $0.id == line.id }
            case .offline:
                failure = ShopNotice(
                    kind: .warning,
                    title: "You're offline",
                    message: "Prices can be saved when you're back online."
                )
            case .failure(let error):
                failure = ShopNotice(
                    kind: .error,
                    title: "Couldn't save a receipt line",
                    message: error.message
                )
            }
            if failure != nil {
                break
            }
        }
        if let failure {
            notice = failure
            if savedCount > 0 {
                state = .review(remaining)
                notice = ShopNotice(
                    kind: failure.kind,
                    title: failure.title,
                    message: "\(savedCount) saved. \(failure.message ?? "")".trimmingCharacters(in: .whitespaces)
                )
            }
        } else {
            state = .saved(count: savedCount)
            notice = ShopNotice(
                kind: .success,
                title: savedCount == 1 ? "Saved 1 price" : "Saved \(savedCount) prices"
            )
        }
    }

    func dismissNotice() {
        notice = nil
    }

    private func poll(jobID: String) async {
        for _ in 0..<maxPolls {
            let result = await service.receiptJob(id: jobID)
            switch result {
            case .success(let job):
                switch job.status {
                case .succeeded:
                    state = job.lines.isEmpty ? .empty : .review(job.lines)
                    return
                case .failed:
                    if job.errorCode == .featureUnavailable {
                        state = .error(.unavailable)
                    } else {
                        state = .error(.message(job.errorMessage ?? "The receipt could not be read."))
                    }
                    return
                case .queued, .running:
                    break
                }
            case .offline:
                state = .error(.offline)
                return
            case .failure(let error):
                state = .error(.message(error.message))
                return
            }
            if pollIntervalNanos > 0 {
                try? await Task.sleep(nanoseconds: pollIntervalNanos)
            }
        }
        state = .error(.message("The receipt is taking too long to read. Try again."))
    }

    private func updateLines(_ transform: (inout [ShopReceiptLine]) -> Void) {
        guard case .review(var lines) = state else { return }
        transform(&lines)
        state = .review(lines)
    }
}

/// The editable fields of one receipt line.
struct ShopReceiptLineUpdate: Equatable, Sendable {
    let id: String
    let name: String
    let priceCents: Int
    let packSize: Double
    let packUnit: String
    let retailer: Retailer
    let isSpecial: Bool
}

enum ShopReceiptFailure: Equatable, Sendable {
    case offline
    case unavailable
    case message(String)

    var title: String {
        switch self {
        case .offline: "You're offline"
        case .unavailable: "No AI connected yet"
        case .message: "Couldn't read the receipt"
        }
    }

    var message: String {
        switch self {
        case .offline: "Connect to the internet and try the receipt again."
        case .unavailable: "Add your own Gemini or Claude key to read receipts."
        case .message(let text): text
        }
    }
}
