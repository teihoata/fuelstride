import Foundation
import FuelstrideKit

/// One screen state shape: loading, content with a stale marker, empty or error.
enum ShopLoadState<Value: Equatable & Sendable>: Equatable, Sendable {
    case loading
    case content(Value, isStale: Bool)
    case empty
    case error(ShopLoadError)

    var value: Value? {
        if case .content(let value, _) = self {
            return value
        }
        return nil
    }

    var isStale: Bool {
        if case .content(_, let stale) = self {
            return stale
        }
        return false
    }

    var hasContent: Bool {
        value != nil
    }
}

/// A load failure shown by a Shop screen.
enum ShopLoadError: Equatable, Sendable {
    case offline
    case server(String)

    var title: String {
        switch self {
        case .offline: "You're offline"
        case .server: "Couldn't load this"
        }
    }

    var message: String {
        switch self {
        case .offline:
            "Connect to the internet and try again. Saved changes will sync when you're back online."
        case .server(let message):
            message
        }
    }
}

/// A short message shown above screen content.
struct ShopNotice: Equatable, Sendable {
    let kind: ShopNoticeKind
    let title: String
    let message: String?
    /// Whether the offline or saved-data status says the same, so the two are never stacked.
    let repeatsStatus: Bool

    init(kind: ShopNoticeKind, title: String, message: String? = nil, repeatsStatus: Bool = false) {
        self.kind = kind
        self.title = title
        self.message = message
        self.repeatsStatus = repeatsStatus
    }
}

enum ShopNoticeKind: Equatable, Sendable {
    case info
    case success
    case warning
    case error
}

/// A price estimate reduced to what the Shop screens display.
struct ShopPriceEstimate: Equatable, Sendable {
    let cents: Int
    let basis: PriceEstimateBasis
    let observedAt: String?
    let retailer: Retailer?

}

/// One item on a grocery list.
struct ShopItem: Identifiable, Equatable, Sendable {
    let id: String
    let name: String
    let quantity: Double
    let unit: QuantityUnit
    let aisle: Aisle
    let estimate: ShopPriceEstimate?
    var checked: Bool
    var version: Int = 1
}

/// A grocery list in the shape the Shop screens use.
struct ShopListData: Identifiable, Equatable, Sendable {
    let id: String
    let title: String
    var retailer: Retailer?
    var items: [ShopItem]

    init(id: String, title: String, retailer: Retailer?, items: [ShopItem]) {
        self.id = id
        self.title = title
        self.retailer = retailer
        self.items = items
    }

    var allChecked: Bool {
        !items.isEmpty && items.allSatisfy(\.checked)
    }

    var checkedCount: Int {
        items.filter(\.checked).count
    }

    func item(id: String) -> ShopItem? {
        items.first { $0.id == id }
    }

    mutating func replace(_ item: ShopItem) {
        guard let index = items.firstIndex(where: { $0.id == item.id }) else { return }
        items[index] = item
    }
}

/// The list summaries returned by `GET /v1/grocery-lists`.
struct ShopListsData: Equatable, Sendable {
    let lists: [ShopListData]

}

/// One item's estimate inside the list estimate response.
struct ShopEstimateItem: Identifiable, Equatable, Sendable {
    let itemId: String
    let estimate: ShopPriceEstimate

    var id: String { itemId }

    init(itemId: String, estimate: ShopPriceEstimate) {
        self.itemId = itemId
        self.estimate = estimate
    }
}

/// The list estimate returned by `GET /v1/grocery-lists/:id/estimate`.
struct ShopEstimateData: Equatable, Sendable {
    let listId: String
    let totalCents: Int
    let items: [ShopEstimateItem]

}

/// A pantry item.
struct ShopPantryItem: Identifiable, Equatable, Sendable {
    let id: String
    let name: String
    let quantity: Double
    let unit: QuantityUnit
    let expiresOn: String?

}

/// A price observation saved or read during this session.
struct ShopSavedPrice: Identifiable, Equatable, Sendable {
    let id: String
    let name: String
    let brand: String?
    let retailer: Retailer
    let packSize: Double
    let packUnit: String
    let priceCents: Int
    let observedAt: String?

}

/// The job id returned when a receipt image is queued.
struct ShopReceiptSubmission: Equatable, Sendable {
    let jobId: String

}

/// One line read from a receipt, ready for review and saving.
struct ShopReceiptLine: Identifiable, Equatable, Sendable {
    let id: String
    var name: String
    var brand: String?
    var barcode: String?
    var retailer: Retailer
    var storeName: String?
    var packSize: Double
    var packUnit: String
    var priceCents: Int
    var unitPriceCents: Int
    var unitPriceBasis: UnitPriceBasis
    var memberPriceCents: Int?
    var multiBuy: MultiBuy?
    var isSpecial: Bool
    var validFrom: String?
    var validTo: String?
    var isIncluded: Bool

    init(
        id: String,
        name: String,
        brand: String? = nil,
        barcode: String? = nil,
        retailer: Retailer,
        storeName: String? = nil,
        packSize: Double,
        packUnit: String,
        priceCents: Int,
        unitPriceCents: Int,
        unitPriceBasis: UnitPriceBasis,
        memberPriceCents: Int? = nil,
        multiBuy: MultiBuy? = nil,
        isSpecial: Bool = false,
        validFrom: String? = nil,
        validTo: String? = nil,
        isIncluded: Bool = true
    ) {
        self.id = id
        self.name = name
        self.brand = brand
        self.barcode = barcode
        self.retailer = retailer
        self.storeName = storeName
        self.packSize = packSize
        self.packUnit = packUnit
        self.priceCents = priceCents
        self.unitPriceCents = unitPriceCents
        self.unitPriceBasis = unitPriceBasis
        self.memberPriceCents = memberPriceCents
        self.multiBuy = multiBuy
        self.isSpecial = isSpecial
        self.validFrom = validFrom
        self.validTo = validTo
        self.isIncluded = isIncluded
    }

    var isValid: Bool {
        !name.trimmingCharacters(in: .whitespacesAndNewlines).isEmpty
            && packSize > 0
            && !packUnit.trimmingCharacters(in: .whitespacesAndNewlines).isEmpty
            && priceCents > 0
            && unitPriceCents >= 0
    }

    func makeCreateBody() -> PriceObservationCreateBody {
        PriceObservationCreateBody(
            name: name.trimmingCharacters(in: .whitespacesAndNewlines),
            brand: Self.nonEmpty(brand),
            barcode: Self.nonEmpty(barcode),
            retailer: retailer,
            storeName: Self.nonEmpty(storeName),
            packSize: packSize,
            packUnit: packUnit.trimmingCharacters(in: .whitespacesAndNewlines),
            priceCents: priceCents,
            unitPriceCents: unitPriceCents,
            unitPriceBasis: unitPriceBasis,
            memberPriceCents: memberPriceCents,
            multiBuy: multiBuy,
            isSpecial: isSpecial,
            validFrom: validFrom,
            validTo: validTo
        )
    }

    private static func nonEmpty(_ value: String?) -> String? {
        guard let value else { return nil }
        let trimmed = value.trimmingCharacters(in: .whitespacesAndNewlines)
        return trimmed.isEmpty ? nil : trimmed
    }
}

/// The result of reading a receipt job.
struct ShopReceiptJob: Equatable, Sendable {
    let status: JobStatus
    let lines: [ShopReceiptLine]
    let errorMessage: String?
    let errorCode: APIErrorCode?

    init(
        status: JobStatus,
        lines: [ShopReceiptLine],
        errorMessage: String? = nil,
        errorCode: APIErrorCode? = nil
    ) {
        self.status = status
        self.lines = lines
        self.errorMessage = errorMessage
        self.errorCode = errorCode
    }
}

/// Sheets presented by the receipt scanner.
enum ShopReceiptSheet: String, Identifiable {
    case camera
    case aiKey

    var id: String { rawValue }
}
