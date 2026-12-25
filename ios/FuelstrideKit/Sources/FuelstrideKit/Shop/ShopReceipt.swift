import Foundation

/// A grocery item reduced to what the till receipt needs to lay it out.
public struct ShopReceiptEntry: Equatable, Sendable {
    public let id: String
    public let aisle: Aisle
    public let isTicked: Bool

    public init(id: String, aisle: Aisle, isTicked: Bool) {
        self.id = id
        self.aisle = aisle
        self.isTicked = isTicked
    }
}

/// One tab of the receipt: an aisle, or the trolley when `aisle` is `nil`.
public struct ShopReceiptGroup: Equatable, Sendable {
    public let aisle: Aisle?
    public let itemIDs: [String]

    public var id: String { aisle?.rawValue ?? "trolley" }
}

/// The rules behind the Shop receipt and its till total.
public enum ShopReceipt {
    /// Unticked items grouped by aisle in store order, then every ticked item in the trolley.
    public static func groups(_ entries: [ShopReceiptEntry]) -> [ShopReceiptGroup] {
        var groups = Aisle.allCases.compactMap { aisle -> ShopReceiptGroup? in
            let ids = entries.filter { $0.aisle == aisle && !$0.isTicked }.map(\.id)
            return ids.isEmpty ? nil : ShopReceiptGroup(aisle: aisle, itemIDs: ids)
        }
        let ticked = Aisle.allCases.flatMap { aisle in
            entries.filter { $0.aisle == aisle && $0.isTicked }.map(\.id)
        }
        if !ticked.isEmpty {
            groups.append(ShopReceiptGroup(aisle: nil, itemIDs: ticked))
        }
        return groups
    }

    public static func itemsLeft(_ entries: [ShopReceiptEntry]) -> Int {
        entries.filter { !$0.isTicked }.count
    }

    /// The estimate for what is still to be bought: the list's total less the ticked items.
    public static func leftToBuyCents(
        totalCents: Int,
        estimates: [String: Int],
        entries: [ShopReceiptEntry]
    ) -> Int {
        guard itemsLeft(entries) > 0 else { return 0 }
        let inTrolley = entries.filter(\.isTicked).reduce(0) { $0 + (estimates[$1.id] ?? 0) }
        return max(0, totalCents - inTrolley)
    }

    /// Said under the total, so it is not read as the price of the whole list.
    public static func unpricedNote(_ count: Int) -> String? {
        guard count > 0 else { return nil }
        let words = count == 1 ? "1 item has no price" : "\(count) items have no price"
        return "Not counted: \(words)"
    }

    /// Whether any item on the list has a price, so a total of $0.00 means free rather than unknown.
    public static func hasPriced(_ bases: [PriceEstimateBasis]) -> Bool {
        bases.contains { $0 != .none }
    }

    /// The mark printed after a price that is not from the person's own price book.
    public static func priceMark(_ basis: PriceEstimateBasis) -> String {
        switch basis {
        case .nationalAverage: "*"
        case .feed: "†"
        case .ownPrice, .none: ""
        }
    }

    /// A price in the receipt's right-hand column: no currency sign, with its mark.
    public static func priceText(cents: Int?, basis: PriceEstimateBasis?) -> String {
        guard let cents, let basis, basis != .none else { return "–" }
        let remainder = cents % 100
        let padded = remainder < 10 ? "0\(remainder)" : "\(remainder)"
        return "\(cents / 100).\(padded)\(priceMark(basis))"
    }

    /// The key printed under the receipt for the marks it uses.
    public static func legend(_ bases: [PriceEstimateBasis]) -> [String] {
        var lines: [String] = []
        if bases.contains(.nationalAverage) {
            lines.append("* National average")
        }
        if bases.contains(.feed) {
            lines.append("† Price feed")
        }
        return lines
    }

    /// Grams and millilitres from 1,000 up, as a person would say them: "1.2 kg", "1 L". Nil for
    /// anything smaller or counted another way, which is shown as stored. Display only.
    public static func largeQuantity(_ amount: Double, unit: String) -> String? {
        let larger: String
        switch unit.lowercased() {
        case "g": larger = "kg"
        case "ml": larger = "L"
        default: return nil
        }
        guard amount.isFinite, amount >= 1000, amount < 1e12 else { return nil }
        // The amount in grams or millilitres is the number of thousandths of the larger unit.
        let thousandths = Int(amount.rounded())
        var fraction = String(1000 + thousandths % 1000).dropFirst()
        while fraction.hasSuffix("0") {
            fraction = fraction.dropLast()
        }
        let decimals = fraction.isEmpty ? "" : ".\(fraction)"
        return "\(thousandths / 1000)\(decimals) \(larger)"
    }

    /// What VoiceOver reads for the till total: the label, the amount, then where it came from.
    public static func totalSummary(label: String, amount: String, basis: String?) -> String {
        [label.replacingOccurrences(of: " · ", with: ", "), amount, basis]
            .compactMap { $0 }
            .joined(separator: ", ")
    }
}
