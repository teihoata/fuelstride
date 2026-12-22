import Foundation
import FuelstrideKit

/// Turns a receipt-reading job into review lines. Lines are accepted from
/// `result.observations` as an array of price observation objects; unknown
/// fields are ignored so extra server fields do not break the review.
enum ShopReceiptParser {
    static func parse(job: Job) -> ShopReceiptJob {
        switch job.status {
        case .queued, .running:
            return ShopReceiptJob(status: job.status, lines: [])
        case .failed:
            let message = job.error?.message ?? "The receipt could not be read."
            return ShopReceiptJob(
                status: .failed,
                lines: [],
                errorMessage: message,
                errorCode: job.error?.code
            )
        case .succeeded:
            return ShopReceiptJob(status: .succeeded, lines: extractLines(from: job.result))
        }
    }

    static func extractLines(from result: JSONValue?) -> [ShopReceiptLine] {
        guard let result else { return [] }
        if case .object(let dictionary) = result,
           let observations = dictionary["observations"],
           case .array(let values) = observations {
            return values.enumerated().compactMap { index, value in
                parseLine(value, index: index)
            }
        }
        if case .array(let values) = result {
            return values.enumerated().compactMap { index, value in
                parseLine(value, index: index)
            }
        }
        return []
    }

    static func parseLine(_ value: JSONValue, index: Int) -> ShopReceiptLine? {
        guard case .object(let dictionary) = value else { return nil }
        guard let name = dictionary["name"]?.stringValue?.trimmingCharacters(in: .whitespacesAndNewlines),
              !name.isEmpty
        else {
            return nil
        }
        guard let priceCents = intValue(dictionary["priceCents"]), priceCents > 0 else {
            return nil
        }
        guard let packSize = numberValue(dictionary["packSize"]), packSize > 0 else {
            return nil
        }
        guard let packUnit = dictionary["packUnit"]?.stringValue?
            .trimmingCharacters(in: .whitespacesAndNewlines),
            !packUnit.isEmpty
        else {
            return nil
        }
        let retailer = dictionary["retailer"]?.stringValue
            .flatMap(Retailer.init(rawValue:)) ?? .other
        let preferredBasis = dictionary["unitPriceBasis"]?.stringValue
            .flatMap(UnitPriceBasis.init(rawValue:))
        var unitPriceCents = intValue(dictionary["unitPriceCents"])
        var unitPriceBasis = preferredBasis
        if unitPriceCents == nil || unitPriceBasis == nil {
            guard let computed = ShopUnitPrice.calculate(
                priceCents: priceCents,
                packSize: packSize,
                packUnit: packUnit,
                preferredBasis: preferredBasis
            ) else {
                return nil
            }
            unitPriceCents = computed.cents
            unitPriceBasis = computed.basis
        }
        guard let unitPriceCents, let unitPriceBasis else { return nil }
        let id = dictionary["id"]?.stringValue ?? "receipt-line-\(index)"
        return ShopReceiptLine(
            id: id,
            name: name,
            brand: dictionary["brand"]?.stringValue,
            barcode: dictionary["barcode"]?.stringValue,
            retailer: retailer,
            storeName: dictionary["storeName"]?.stringValue,
            packSize: packSize,
            packUnit: packUnit,
            priceCents: priceCents,
            unitPriceCents: unitPriceCents,
            unitPriceBasis: unitPriceBasis,
            memberPriceCents: intValue(dictionary["memberPriceCents"]),
            multiBuy: parseMultiBuy(dictionary["multiBuy"]),
            isSpecial: dictionary["isSpecial"]?.boolValue ?? false,
            validFrom: dictionary["validFrom"]?.stringValue,
            validTo: dictionary["validTo"]?.stringValue
        )
    }

    private static func parseMultiBuy(_ value: JSONValue?) -> MultiBuy? {
        guard case .object(let dictionary) = value,
              let quantity = intValue(dictionary["quantity"]),
              let totalCents = intValue(dictionary["totalCents"]),
              quantity >= 2,
              totalCents >= 0
        else {
            return nil
        }
        return MultiBuy(quantity: quantity, totalCents: totalCents)
    }

    private static func intValue(_ value: JSONValue?) -> Int? {
        guard let value else { return nil }
        switch value {
        case .int(let number): return number
        case .double(let number): return Int(number.rounded())
        default: return nil
        }
    }

    private static func numberValue(_ value: JSONValue?) -> Double? {
        guard let value else { return nil }
        switch value {
        case .int(let number): return Double(number)
        case .double(let number): return number
        default: return nil
        }
    }
}

extension JSONValue {
    var boolValue: Bool? {
        if case .bool(let value) = self {
            return value
        }
        return nil
    }
}
