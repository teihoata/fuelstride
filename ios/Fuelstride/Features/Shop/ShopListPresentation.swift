import FuelstrideDesign
import FuelstrideKit

/// What the receipt and the hero say, worked out from the list and its estimate.
extension ShopListViewModel {
    private var receiptEntries: [ShopReceiptEntry] {
        (state.value?.items ?? []).map {
            ShopReceiptEntry(id: $0.id, aisle: $0.aisle, isTicked: $0.checked)
        }
    }

    private var estimatesByItem: [String: ShopPriceEstimate] {
        var estimates: [String: ShopPriceEstimate] = [:]
        for item in estimateState.value?.items ?? [] {
            estimates[item.itemId] = item.estimate
        }
        for item in state.value?.items ?? [] {
            if let estimate = item.estimate {
                estimates[item.id] = estimate
            }
        }
        return estimates
    }

    var leftToBuyCents: Int {
        ShopReceipt.leftToBuyCents(
            totalCents: estimateState.value?.totalCents ?? 0,
            estimates: Dictionary(
                (estimateState.value?.items ?? []).map { ($0.itemId, $0.estimate.cents) }
            ) { first, _ in first },
            entries: receiptEntries
        )
    }

    var totalLabel: String {
        Statements.itemsLeft(ShopReceipt.itemsLeft(receiptEntries))
    }

    /// The hero as one VoiceOver sentence.
    var totalSummary: String {
        ShopReceipt.totalSummary(
            label: totalLabel,
            amount: ShopFormat.money(leftToBuyCents),
            basis: estimateSummary
        )
    }

    /// Whether any item on the list has a price, so a zero total is not read as free.
    var hasPricedItem: Bool {
        ShopReceipt.hasPriced((estimateState.value?.items ?? []).map(\.estimate.basis))
    }

    /// Items still to buy that the total says nothing about.
    var unpricedCount: Int {
        let estimates = estimatesByItem
        return receiptEntries.filter { entry in
            let basis = estimates[entry.id]?.basis
            return !entry.isTicked && (basis == nil || basis == PriceEstimateBasis.none)
        }.count
    }

    /// The sentence under a list with no prices: what was not counted, then how to add a price.
    var unpricedDetail: String {
        let guidance = "Add a price by hand or scan a receipt and it will show here."
        guard let note = ShopReceipt.unpricedNote(unpricedCount) else { return guidance }
        return "\(note). \(guidance)"
    }

    var priceLegend: [String] {
        ShopReceipt.legend(estimatesByItem.values.map(\.basis))
    }

    var receiptSections: [ReceiptSection] {
        let estimates = estimatesByItem
        let items = Dictionary((state.value?.items ?? []).map { ($0.id, $0) }) { first, _ in first }
        return ShopReceipt.groups(receiptEntries).map { group in
            ReceiptSection(
                id: group.id,
                title: group.aisle.map(ShopFormat.aisleTitle) ?? "In the trolley",
                aisle: group.aisle.map { DesignAisle(rawValue: $0.rawValue) ?? .other },
                // The design language names no trolley colour, so it takes Shop's energy.
                energy: group.aisle == nil ? .fuel : nil,
                lines: group.itemIDs.compactMap { items[$0] }.map { receiptLine($0, estimate: estimates[$0.id]) }
            )
        }
    }

    private func receiptLine(_ item: ShopItem, estimate: ShopPriceEstimate?) -> ReceiptLine {
        let quantity = ShopFormat.quantity(item.quantity, unit: item.unit)
        let price = ShopFormat.itemEstimate(estimate) ?? "no price"
        return ReceiptLine(
            id: item.id,
            name: item.name,
            quantity: quantity,
            price: ShopReceipt.priceText(cents: estimate?.cents, basis: estimate?.basis),
            isTicked: item.checked,
            spokenLabel: item.checked ? "Mark \(item.name) as not bought" : "Mark \(item.name) as bought",
            spokenValue: "\(item.checked ? "Ticked" : "Not ticked"), \(quantity), \(price)"
        )
    }

    /// Why the list on screen may be behind the server, or nil when it is current.
    var syncStatus: String? {
        var parts: [String] = []
        if pendingCount == 1 {
            parts.append("1 ticked change will sync when you're back online.")
        } else if pendingCount > 1 {
            parts.append("\(pendingCount) ticked changes will sync when you're back online.")
        }
        return parts.isEmpty ? nil : parts.joined(separator: " ")
    }
}
