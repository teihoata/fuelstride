import Foundation

public struct GroceryListCreateBody: Codable, Equatable, Sendable {
    public let title: String
    public let mealPlanId: String?
    public let retailer: Retailer?

    public init(title: String, mealPlanId: String? = nil, retailer: Retailer? = nil) {
        self.title = title
        self.mealPlanId = mealPlanId
        self.retailer = retailer
    }

    enum CodingKeys: String, CodingKey, CaseIterable, StrictCodingKey {
        case title, mealPlanId, retailer
    }
}

public struct GroceryListUpdateBody: Codable, Equatable, Sendable {
    public let title: String?
    public let retailer: Retailer?

    public init(title: String? = nil, retailer: Retailer? = nil) {
        self.title = title
        self.retailer = retailer
    }

    enum CodingKeys: String, CodingKey, CaseIterable, StrictCodingKey {
        case title, retailer
    }
}

public struct GroceryItemUpdateBody: Codable, Equatable, Sendable {
    public let checked: Bool?
    public let quantity: Double?

    public init(checked: Bool? = nil, quantity: Double? = nil) {
        self.checked = checked
        self.quantity = quantity
    }

    enum CodingKeys: String, CodingKey, CaseIterable, StrictCodingKey {
        case checked, quantity
    }
}

public struct GroceryEstimateItem: Codable, Equatable, Sendable {
    public let itemId: String
    public let estimate: PriceEstimate

    enum CodingKeys: String, CodingKey, CaseIterable, StrictCodingKey {
        case itemId, estimate
    }
}

public struct GroceryListEstimateResponse: Codable, Equatable, Sendable {
    public let listId: String
    public let totalCents: Int
    public let items: [GroceryEstimateItem]

    enum CodingKeys: String, CodingKey, CaseIterable, StrictCodingKey {
        case listId, totalCents, items
    }
}

public struct PantryItemCreateBody: Codable, Equatable, Sendable {
    public let name: String
    public let quantity: Double
    public let unit: QuantityUnit
    public let expiresOn: String?

    public init(name: String, quantity: Double, unit: QuantityUnit, expiresOn: String? = nil) {
        self.name = name
        self.quantity = quantity
        self.unit = unit
        self.expiresOn = expiresOn
    }

    enum CodingKeys: String, CodingKey, CaseIterable, StrictCodingKey {
        case name, quantity, unit, expiresOn
    }
}

public struct PantryItemUpdateBody: Codable, Equatable, Sendable {
    public let name: String?
    public let quantity: Double?
    public let unit: QuantityUnit?
    public let expiresOn: String?

    public init(
        name: String? = nil,
        quantity: Double? = nil,
        unit: QuantityUnit? = nil,
        expiresOn: String? = nil
    ) {
        self.name = name
        self.quantity = quantity
        self.unit = unit
        self.expiresOn = expiresOn
    }

    enum CodingKeys: String, CodingKey, CaseIterable, StrictCodingKey {
        case name, quantity, unit, expiresOn
    }
}

public struct PriceObservationCreateBody: Codable, Equatable, Sendable {
    public let name: String
    public let brand: String?
    public let barcode: String?
    public let retailer: Retailer
    public let storeName: String?
    public let packSize: Double
    public let packUnit: String
    public let priceCents: Int
    public let unitPriceCents: Int
    public let unitPriceBasis: UnitPriceBasis
    public let memberPriceCents: Int?
    public let multiBuy: MultiBuy?
    public let isSpecial: Bool
    public let validFrom: String?
    public let validTo: String?

    public init(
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
        isSpecial: Bool,
        validFrom: String? = nil,
        validTo: String? = nil
    ) {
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
    }

    enum CodingKeys: String, CodingKey, CaseIterable, StrictCodingKey {
        case name, brand, barcode, retailer, storeName, packSize, packUnit
        case priceCents, unitPriceCents, unitPriceBasis, memberPriceCents, multiBuy
        case isSpecial, validFrom, validTo
    }
}

public struct ReceiptScanBody: Codable, Equatable, Sendable {
    public let imageBase64: String
    public let mediaType: ReceiptMediaType

    public init(imageBase64: String, mediaType: ReceiptMediaType) {
        self.imageBase64 = imageBase64
        self.mediaType = mediaType
    }

    enum CodingKeys: String, CodingKey, CaseIterable, StrictCodingKey {
        case imageBase64, mediaType
    }
}
