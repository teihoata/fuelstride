import Foundation
import FuelstrideKit

/// The pack units a person can enter by hand.
enum ShopPackUnit: String, CaseIterable, Hashable, Sendable {
    case gram = "g"
    case millilitre = "ml"
    case each

    var title: String {
        switch self {
        case .gram: "g"
        case .millilitre: "mL"
        case .each: "each"
        }
    }

    var allowedBases: [UnitPriceBasis] {
        switch self {
        case .gram: [.kg, .oneHundredGrams]
        case .millilitre: [.litre, .oneHundredMillilitres]
        case .each: [.each]
        }
    }

    var defaultBasis: UnitPriceBasis {
        switch self {
        case .gram: .kg
        case .millilitre: .litre
        case .each: .each
        }
    }
}

/// A calculated unit price and the basis it uses.
struct ShopUnitPriceResult: Equatable, Sendable {
    let cents: Int
    let basis: UnitPriceBasis
}

enum ShopUnitPrice {
    static func shortBasisTitle(_ basis: UnitPriceBasis) -> String {
        switch basis {
        case .kg: "kg"
        case .oneHundredGrams: "100 g"
        case .litre: "L"
        case .oneHundredMillilitres: "100 mL"
        case .each: "each"
        }
    }

    /// Calculates a unit price from the pack price and size. Returns nil when the
    /// pack unit is not recognised or does not match the requested basis.
    static func calculate(
        priceCents: Int,
        packSize: Double,
        packUnit: String,
        preferredBasis: UnitPriceBasis? = nil
    ) -> ShopUnitPriceResult? {
        guard priceCents >= 0, packSize > 0, packSize.isFinite else { return nil }
        let unit = packUnit.trimmingCharacters(in: .whitespacesAndNewlines).lowercased()
        if let mass = massInGrams(packSize: packSize, unit: unit) {
            let basis = choose(
                preferredBasis,
                allowed: [.kg, .oneHundredGrams],
                fallback: .kg
            )
            guard let basis else { return nil }
            let units = basis == .kg ? mass / 1000 : mass / 100
            return result(priceCents: priceCents, units: units, basis: basis)
        }
        if let volume = volumeInMillilitres(packSize: packSize, unit: unit) {
            let basis = choose(
                preferredBasis,
                allowed: [.litre, .oneHundredMillilitres],
                fallback: .litre
            )
            guard let basis else { return nil }
            let units = basis == .litre ? volume / 1000 : volume / 100
            return result(priceCents: priceCents, units: units, basis: basis)
        }
        if unit == "each" || unit == "ea" || unit == "item" || unit == "items" {
            let basis = choose(preferredBasis, allowed: [.each], fallback: .each)
            guard let basis else { return nil }
            return result(priceCents: priceCents, units: packSize, basis: basis)
        }
        return nil
    }

    private static func choose(
        _ preferred: UnitPriceBasis?,
        allowed: [UnitPriceBasis],
        fallback: UnitPriceBasis
    ) -> UnitPriceBasis? {
        guard let preferred else { return fallback }
        return allowed.contains(preferred) ? preferred : nil
    }

    private static func result(
        priceCents: Int,
        units: Double,
        basis: UnitPriceBasis
    ) -> ShopUnitPriceResult? {
        guard units > 0, units.isFinite else { return nil }
        let scaled = Double(priceCents) / units
        guard scaled.isFinite, scaled < Double(Int.max) else { return nil }
        return ShopUnitPriceResult(cents: Int(scaled.rounded()), basis: basis)
    }

    private static func massInGrams(packSize: Double, unit: String) -> Double? {
        switch unit {
        case "g", "gram", "grams": packSize
        case "kg", "kilogram", "kilograms": packSize * 1000
        default: nil
        }
    }

    private static func volumeInMillilitres(packSize: Double, unit: String) -> Double? {
        switch unit {
        case "ml", "millilitre", "millilitres": packSize
        case "l", "litre", "litres": packSize * 1000
        default: nil
        }
    }
}

/// A validation failure while building a hand-entered price.
struct ShopDraftError: Error, Equatable, Sendable {
    let message: String
}

/// The hand-entered price form.
struct ShopPriceDraft: Equatable, Sendable {
    var name: String = ""
    var brand: String = ""
    var retailer: Retailer = .woolworthsNZ
    var storeName: String = ""
    var priceText: String = ""
    var packSizeText: String = "1"
    var packUnit: ShopPackUnit = .gram
    var unitPriceBasis: UnitPriceBasis = .kg
    var memberPriceText: String = ""
    var isSpecial: Bool = false

    mutating func selectPackUnit(_ unit: ShopPackUnit) {
        packUnit = unit
        if !unit.allowedBases.contains(unitPriceBasis) {
            unitPriceBasis = unit.defaultBasis
        }
    }

    func makeBody() throws -> PriceObservationCreateBody {
        let trimmedName = name.trimmingCharacters(in: .whitespacesAndNewlines)
        guard !trimmedName.isEmpty else {
            throw ShopDraftError(message: "Enter a name for the item.")
        }
        guard let priceCents = Self.parseCents(priceText), priceCents > 0 else {
            throw ShopDraftError(message: "Enter a price in dollars, for example 4.50.")
        }
        guard let packSize = ShopParsing.decimal(packSizeText), packSize > 0 else {
            throw ShopDraftError(message: "Enter a pack size greater than zero.")
        }
        guard packUnit.allowedBases.contains(unitPriceBasis) else {
            throw ShopDraftError(message: "Choose a unit price basis that matches the pack unit.")
        }
        guard let unitPrice = ShopUnitPrice.calculate(
            priceCents: priceCents,
            packSize: packSize,
            packUnit: packUnit.rawValue,
            preferredBasis: unitPriceBasis
        ) else {
            throw ShopDraftError(message: "Couldn't work out the unit price from that pack size.")
        }
        let memberPrice: Int?
        let trimmedMember = memberPriceText.trimmingCharacters(in: .whitespacesAndNewlines)
        if trimmedMember.isEmpty {
            memberPrice = nil
        } else if let cents = Self.parseCents(trimmedMember), cents > 0 {
            memberPrice = cents
        } else {
            throw ShopDraftError(message: "Enter the member price in dollars, for example 4.50.")
        }
        return PriceObservationCreateBody(
            name: trimmedName,
            brand: Self.optionalText(brand),
            barcode: nil,
            retailer: retailer,
            storeName: Self.optionalText(storeName),
            packSize: packSize,
            packUnit: packUnit.rawValue,
            priceCents: priceCents,
            unitPriceCents: unitPrice.cents,
            unitPriceBasis: unitPrice.basis,
            memberPriceCents: memberPrice,
            multiBuy: nil,
            isSpecial: isSpecial,
            validFrom: nil,
            validTo: nil
        )
    }

    var unitPricePreview: String? {
        guard let body = try? makeBody() else { return nil }
        return "\(ShopFormat.money(body.unitPriceCents)) per \(ShopUnitPrice.shortBasisTitle(body.unitPriceBasis))"
    }

    private static func parseCents(_ text: String) -> Int? {
        guard let value = ShopParsing.decimal(text), value > 0, value < 10_000_000 else {
            return nil
        }
        return Int((value * 100).rounded())
    }

    private static func optionalText(_ text: String) -> String? {
        let trimmed = text.trimmingCharacters(in: .whitespacesAndNewlines)
        return trimmed.isEmpty ? nil : trimmed
    }
}

/// Shared parsing for hand-entered numbers and prices.
enum ShopParsing {
    static func decimal(_ text: String) -> Double? {
        var cleaned = text.trimmingCharacters(in: .whitespacesAndNewlines)
        cleaned = cleaned.replacingOccurrences(of: "$", with: "")
        cleaned = cleaned.replacingOccurrences(of: " ", with: "")
        if cleaned.contains(","), cleaned.contains(".") {
            cleaned = cleaned.replacingOccurrences(of: ",", with: "")
        } else {
            cleaned = cleaned.replacingOccurrences(of: ",", with: ".")
        }
        guard !cleaned.isEmpty, let value = Double(cleaned), value.isFinite else {
            return nil
        }
        return value
    }

    static func cents(fromText text: String) -> Int? {
        guard let value = decimal(text), value > 0, value < 10_000_000 else { return nil }
        return Int((value * 100).rounded())
    }

    static func editablePrice(_ cents: Int) -> String {
        String(format: "%.2f", Double(cents) / 100)
    }
}
