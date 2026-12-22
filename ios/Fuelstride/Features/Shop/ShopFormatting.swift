import Foundation
import FuelstrideKit

/// A group of grocery items for one aisle.
struct ShopAisleGroup: Identifiable, Equatable, Sendable {
    let aisle: Aisle
    let title: String
    let items: [ShopItem]

    var id: String { aisle.rawValue }
}

/// Display strings for the Shop screens. All money is NZ dollars, all dates `dd/mm/yyyy`.
enum ShopFormat {
    private static let aisleTitles: [Aisle: String] = [
        .produce: "Produce",
        .bakery: "Bakery",
        .meatSeafood: "Meat and seafood",
        .dairyEggs: "Dairy and eggs",
        .chilled: "Chilled",
        .frozen: "Frozen",
        .pantry: "Pantry",
        .drinks: "Drinks",
        .health: "Health",
        .household: "Household",
        .other: "Other"
    ]

    static func aisleTitle(_ aisle: Aisle) -> String {
        aisleTitles[aisle] ?? "Other"
    }

    static func unitTitle(_ unit: QuantityUnit) -> String {
        switch unit {
        case .gram: "g"
        case .ml: "mL"
        case .each: "each"
        case .tsp: "tsp"
        case .tbsp: "tbsp"
        case .cup: "cup"
        }
    }

    static func amount(_ value: Double) -> String {
        DesignNumber.text(value)
    }

    static func quantity(_ quantity: Double, unit: QuantityUnit) -> String {
        ShopReceipt.largeQuantity(quantity, unit: unit.rawValue)
            ?? "\(DesignNumber.text(quantity)) \(unitTitle(unit))"
    }

    /// A pack size with the unit it was saved with.
    static func pack(_ size: Double, unit: String) -> String {
        ShopReceipt.largeQuantity(size, unit: unit) ?? "\(amount(size)) \(unit)"
    }

    static func localDate(from date: Date) -> String {
        let formatter = DateFormatter()
        formatter.calendar = Calendar(identifier: .gregorian)
        formatter.locale = Locale(identifier: "en_NZ")
        formatter.timeZone = Formatters.pacificAuckland
        formatter.dateFormat = "yyyy-MM-dd"
        return formatter.string(from: date)
    }

    static func date(fromLocalDate localDate: String) -> Date? {
        let formatter = DateFormatter()
        formatter.calendar = Calendar(identifier: .gregorian)
        formatter.locale = Locale(identifier: "en_NZ")
        formatter.timeZone = Formatters.pacificAuckland
        formatter.dateFormat = "yyyy-MM-dd"
        return formatter.date(from: localDate)
    }

    static func money(_ cents: Int) -> String {
        Formatters.formatMoney(cents: cents)
    }

    static func date(_ localDate: String) -> String {
        (try? Formatters.formatDate(localDate)) ?? localDate
    }

    static func observedDate(_ isoDateTime: String) -> String? {
        guard let date = Formatters.parseISODateTime(isoDateTime) else { return nil }
        return Formatters.formatDate(date)
    }

    static func basisTitle(_ basis: PriceEstimateBasis) -> String {
        switch basis {
        case .ownPrice: "Your price"
        case .nationalAverage: "National average"
        case .feed: "Price feed"
        case .none: "No price"
        }
    }

    static func estimateBasis(_ basis: PriceEstimateBasis) -> String {
        switch basis {
        case .ownPrice: "From your prices"
        case .nationalAverage: "National average estimate"
        case .feed: "From a licensed feed"
        case .none: "No estimate yet"
        }
    }

    static func itemEstimate(_ estimate: ShopPriceEstimate?) -> String? {
        guard let estimate, estimate.basis != .none else { return nil }
        return "\(money(estimate.cents)) · \(basisTitle(estimate.basis))"
    }

    /// The total's caption: basis and age, for example
    /// "From your prices, 12/12/2026" or "National average estimate".
    static func estimateSummary(_ estimate: ShopEstimateData?) -> String {
        guard let estimate, !estimate.items.isEmpty else {
            return "Estimated total"
        }
        let estimates = estimate.items.map(\.estimate)
        let bases = Set(estimates.map(\.basis))
        let date = latestObservedDate(estimates)
        let measured = bases.filter { $0 != .none }
        if measured.isEmpty {
            return "No estimate yet"
        }
        if measured.count > 1 {
            return withDate("Mixed estimates", date: date)
        }
        let basis = measured.first ?? .none
        return withDate(estimateBasis(basis), date: date)
    }

    static func shareText(list: ShopListData, estimate: ShopEstimateData?) -> String {
        var lines: [String] = [list.title]
        if let retailer = list.retailer {
            lines.append("At \(ShopRetailers.displayName(retailer))")
        }
        for group in groupedItems(list.items) {
            lines.append("")
            lines.append(group.title)
            for item in group.items {
                let tick = item.checked ? "[x]" : "[ ]"
                lines.append("\(tick) \(item.name) \(quantity(item.quantity, unit: item.unit))")
            }
        }
        if let estimate, !estimate.items.isEmpty {
            lines.append("")
            lines.append("Estimated total \(money(estimate.totalCents)) · \(estimateSummary(estimate))")
        }
        return lines.joined(separator: "\n")
    }

    static func groupedItems(_ items: [ShopItem]) -> [ShopAisleGroup] {
        Aisle.allCases.compactMap { aisle in
            let matching = items.filter { $0.aisle == aisle }
            guard !matching.isEmpty else { return nil }
            return ShopAisleGroup(aisle: aisle, title: aisleTitle(aisle), items: matching)
        }
    }

    private static func latestObservedDate(_ estimates: [ShopPriceEstimate]) -> String? {
        let dates = estimates.compactMap(\.observedAt).compactMap(Formatters.parseISODateTime)
        guard let latest = dates.max() else { return nil }
        return Formatters.formatDate(latest)
    }

    private static func withDate(_ text: String, date: String?) -> String {
        guard let date else { return text }
        return "\(text), \(date)"
    }
}

/// Formatting a number the same way the design system does, without a UI dependency.
private enum DesignNumber {
    static func text(_ value: Double) -> String {
        let tenths = Int((abs(value) * 10).rounded())
        let whole = tenths / 10
        let fraction = tenths % 10
        let sign = value < 0 ? "-" : ""
        return fraction == 0 ? "\(sign)\(whole)" : "\(sign)\(whole).\(fraction)"
    }
}

/// Display names and search links for NZ retailers, matching the table in
/// `packages/core/src/grocery/retailers.ts`. Retailers without a public product
/// search have no link.
struct ShopRetailerInfo: Equatable, Sendable {
    let displayName: String
    let searchURLTemplate: String?
}

enum ShopRetailers {
    private static let table: [Retailer: ShopRetailerInfo] = [
        .woolworthsNZ: ShopRetailerInfo(
            displayName: "Woolworths NZ",
            searchURLTemplate: "https://www.woolworths.co.nz/shop/searchproducts?search={query}"
        ),
        .newWorld: ShopRetailerInfo(
            displayName: "New World",
            searchURLTemplate: "https://www.newworld.co.nz/shop/search?pg=1&q={query}"
        ),
        .paknsave: ShopRetailerInfo(
            displayName: "PAK'nSAVE",
            searchURLTemplate: "https://www.paknsave.co.nz/shop/search?pg=1&q={query}"
        ),
        .fourSquare: ShopRetailerInfo(displayName: "Four Square", searchURLTemplate: nil),
        .freshchoice: ShopRetailerInfo(
            displayName: "FreshChoice",
            searchURLTemplate: "https://www.freshchoice.co.nz/search/SearchForm/?Search={query}"
        ),
        .supervalue: ShopRetailerInfo(
            displayName: "SuperValue",
            searchURLTemplate: "https://www.supervalue.co.nz/search/SearchForm/?Search={query}"
        ),
        .theWarehouse: ShopRetailerInfo(
            displayName: "The Warehouse",
            searchURLTemplate: "https://www.thewarehouse.co.nz/search?q={query}"
        ),
        .costcoNZ: ShopRetailerInfo(
            displayName: "Costco NZ",
            searchURLTemplate: "https://www.costco.co.nz/search/?text={query}"
        ),
        .other: ShopRetailerInfo(displayName: "Other", searchURLTemplate: nil)
    ]

    static func displayName(_ retailer: Retailer) -> String {
        table[retailer]?.displayName ?? retailer.rawValue
    }

    static func searchURL(retailer: Retailer, itemName: String) -> URL? {
        let query = itemName.trimmingCharacters(in: .whitespacesAndNewlines)
            .split(whereSeparator: \.isWhitespace)
            .joined(separator: " ")
        guard !query.isEmpty, let template = table[retailer]?.searchURLTemplate else {
            return nil
        }
        let encoded = query.addingPercentEncoding(withAllowedCharacters: .urlQueryAllowed) ?? query
        return URL(string: template.replacingOccurrences(of: "{query}", with: encoded))
    }
}

extension ShopListData {
    func shareText(estimate: ShopEstimateData?) -> String {
        ShopFormat.shareText(list: self, estimate: estimate)
    }
}
