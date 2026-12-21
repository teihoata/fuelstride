import Foundation

public struct GroceryListCreateBody: Codable, Equatable, Sendable {
    public let title: String
    public let mealPlanId: String?
    public let retailer: Retailer?
    public let mealPlan: MealPlan?
    public let recipes: [Recipe]?

    public init(
        title: String,
        mealPlanId: String? = nil,
        retailer: Retailer? = nil,
        mealPlan: MealPlan? = nil,
        recipes: [Recipe]? = nil
    ) {
        self.title = title
        self.mealPlanId = mealPlanId
        self.retailer = retailer
        self.mealPlan = mealPlan
        self.recipes = recipes
    }

    enum CodingKeys: String, CodingKey, CaseIterable, StrictCodingKey {
        case title, mealPlanId, retailer, mealPlan, recipes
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
    public let version: Int
    public let checked: Bool?
    public let quantity: Double?

    public init(version: Int, checked: Bool? = nil, quantity: Double? = nil) {
        self.version = version
        self.checked = checked
        self.quantity = quantity
    }

    enum CodingKeys: String, CodingKey, CaseIterable, StrictCodingKey {
        case version, checked, quantity
    }
}

public struct GroceryEstimateItem: Codable, Equatable, Sendable {
    public let itemId: String
    public let estimate: PriceEstimate
    public let ageDays: Int?

    enum CodingKeys: String, CodingKey, CaseIterable, StrictCodingKey {
        case itemId, estimate, ageDays
    }
}

public struct EstimateCounts: Codable, Equatable, Sendable {
    public let ownPrice: Int
    public let feed: Int
    public let nationalAverage: Int
    public let none: Int

    enum CodingKeys: String, CodingKey, CaseIterable, StrictCodingKey {
        case ownPrice, feed, nationalAverage, none
    }
}

public struct RetailerEstimate: Codable, Equatable, Sendable {
    public let retailer: Retailer
    public let totalCents: Int
    public let pricedCount: Int
    public let estimatedCount: Int
    public let noPriceCount: Int
    public let counts: EstimateCounts
    public let items: [GroceryEstimateItem]

    enum CodingKeys: String, CodingKey, CaseIterable, StrictCodingKey {
        case retailer, totalCents, pricedCount, estimatedCount, noPriceCount, counts, items
    }
}

public struct GroceryListEstimateResponse: Codable, Equatable, Sendable {
    public let listId: String
    public let totalCents: Int
    public let items: [GroceryEstimateItem]
    public let retailers: [RetailerEstimate]

    enum CodingKeys: String, CodingKey, CaseIterable, StrictCodingKey {
        case listId, totalCents, items, retailers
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
    public let origin: PriceOrigin?
    public let observedAt: String?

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
        validTo: String? = nil,
        origin: PriceOrigin? = nil,
        observedAt: String? = nil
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
        self.origin = origin
        self.observedAt = observedAt
    }

    enum CodingKeys: String, CodingKey, CaseIterable, StrictCodingKey {
        case name, brand, barcode, retailer, storeName, packSize, packUnit
        case priceCents, unitPriceCents, unitPriceBasis, memberPriceCents, multiBuy
        case isSpecial, validFrom, validTo, origin, observedAt
    }
}

public struct ReceiptScanBody: Codable, Equatable, Sendable {
    public let imageBase64: String
    public let mediaType: ReceiptMediaType
    public let retailer: Retailer?
    public let storeName: String?

    public init(
        imageBase64: String,
        mediaType: ReceiptMediaType,
        retailer: Retailer? = nil,
        storeName: String? = nil
    ) {
        self.imageBase64 = imageBase64
        self.mediaType = mediaType
        self.retailer = retailer
        self.storeName = storeName
    }

    enum CodingKeys: String, CodingKey, CaseIterable, StrictCodingKey {
        case imageBase64, mediaType, retailer, storeName
    }
}
