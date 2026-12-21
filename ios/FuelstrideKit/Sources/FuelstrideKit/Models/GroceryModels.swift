import Foundation

public struct RetailerInfo: Codable, Equatable, Sendable {
    public let id: Retailer
    public let displayName: String
    public let hasMemberPricing: Bool
    public let searchUrlTemplate: String?

    enum CodingKeys: String, CodingKey, CaseIterable, StrictCodingKey {
        case id, displayName, hasMemberPricing, searchUrlTemplate
    }
}

public struct PriceEstimate: Codable, Equatable, Sendable {
    public let cents: Int
    public let basis: PriceEstimateBasis
    public let observedAt: String?
    public let retailer: Retailer?

    enum CodingKeys: String, CodingKey, CaseIterable, StrictCodingKey {
        case cents, basis, observedAt, retailer
    }
}

public struct GroceryItem: Codable, Equatable, Sendable {
    public let id: String
    public let name: String
    public let quantity: Double
    public let unit: QuantityUnit
    public let grams: Double?
    public let aisle: Aisle
    public let checked: Bool
    public let fromRecipeIds: [String]
    public let version: Int
    public let estimate: PriceEstimate?

    enum CodingKeys: String, CodingKey, CaseIterable, StrictCodingKey {
        case id, name, quantity, unit, grams, aisle, checked, fromRecipeIds, version, estimate
    }
}

public struct GroceryList: Codable, Equatable, Sendable {
    public let id: String
    public let userId: String
    public let mealPlanId: String?
    public let title: String
    public let retailer: Retailer?
    public let items: [GroceryItem]

    enum CodingKeys: String, CodingKey, CaseIterable, StrictCodingKey {
        case id, userId, mealPlanId, title, retailer, items
    }
}

public struct PantryItem: Codable, Equatable, Sendable {
    public let id: String
    public let userId: String
    public let name: String
    public let quantity: Double
    public let unit: QuantityUnit
    public let expiresOn: String?

    enum CodingKeys: String, CodingKey, CaseIterable, StrictCodingKey {
        case id, userId, name, quantity, unit, expiresOn
    }
}

public struct MultiBuy: Codable, Equatable, Sendable {
    public let quantity: Int
    public let totalCents: Int

    public init(quantity: Int, totalCents: Int) {
        self.quantity = quantity
        self.totalCents = totalCents
    }

    enum CodingKeys: String, CodingKey, CaseIterable, StrictCodingKey {
        case quantity, totalCents
    }
}

public struct PriceObservation: Codable, Equatable, Sendable {
    public let id: String
    public let userId: String?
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
    public let observedAt: String
    public let origin: PriceOrigin

    enum CodingKeys: String, CodingKey, CaseIterable, StrictCodingKey {
        case id, userId, name, brand, barcode, retailer, storeName, packSize, packUnit
        case priceCents, unitPriceCents, unitPriceBasis, memberPriceCents, multiBuy
        case isSpecial, validFrom, validTo, observedAt, origin
    }
}

public struct Proposal: Codable, Equatable, Sendable {
    public let id: String
    public let userId: String
    public let kind: ProposalKind
    public let payload: JSONValue
    public let summary: String
    public let status: ProposalStatus
    public let createdBy: ProposalCreator

    enum CodingKeys: String, CodingKey, CaseIterable, StrictCodingKey {
        case id, userId, kind, payload, summary, status, createdBy
    }
}
