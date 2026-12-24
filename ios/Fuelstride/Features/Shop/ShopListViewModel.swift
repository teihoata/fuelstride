import Foundation
import FuelstrideKit
import Observation

/// The Shop tab's grocery list: grouped items, offline tick-off with merge,
/// estimate summary, retailer choice, share text and "already have it".
@MainActor
@Observable
final class ShopListViewModel {
    @ObservationIgnored let service: any ShopService
    @ObservationIgnored var listID: String?
    @ObservationIgnored var hasLoaded = false
    @ObservationIgnored var busyItemIDs: Set<String> = []

    var state: ShopLoadState<ShopListData> {
        didSet { forgetRepeatedNotice() }
    }
    var estimateState: ShopLoadState<ShopEstimateData>
    var retailersState: ShopLoadState<[Retailer]>
    var selectedRetailer: Retailer?
    var pendingEdits: [String: Bool] = [:]
    var pendingCount = 0 {
        didSet { forgetRepeatedNotice() }
    }
    var isRefreshing = false
    var refreshes = RefreshTracker() {
        didSet { forgetRepeatedNotice() }
    }
    private(set) var toggleTrigger = 0
    private(set) var completionTrigger = 0
    var notice: ShopNotice?

    init(
        service: any ShopService,
        listID: String? = nil,
        state: ShopLoadState<ShopListData> = .loading,
        estimateState: ShopLoadState<ShopEstimateData> = .loading,
        retailersState: ShopLoadState<[Retailer]> = .loading,
        pendingEdits: [String: Bool] = [:]
    ) {
        self.service = service
        self.listID = listID
        self.state = state
        self.estimateState = estimateState
        self.retailersState = retailersState
        self.selectedRetailer = state.value?.retailer
        self.pendingEdits = pendingEdits
        self.pendingCount = pendingEdits.count
    }

    var shopService: any ShopService {
        service
    }

    var availableRetailers: [Retailer] {
        if case .content(let retailers, _) = retailersState, !retailers.isEmpty {
            return retailers
        }
        return Retailer.allCases
    }

    var groupedItems: [ShopAisleGroup] {
        ShopFormat.groupedItems(state.value?.items ?? [])
    }

    var estimateSummary: String {
        let basis = ShopFormat.estimateSummary(estimateState.value)
        guard estimateState.value?.items.isEmpty == false,
              let note = ShopReceipt.unpricedNote(unpricedCount)
        else {
            return basis
        }
        return "\(basis). \(note)"
    }

    var shareText: String {
        guard let list = state.value else { return "" }
        let text = ShopFormat.shareText(list: list, estimate: estimateState.value)
        let note = estimateState.value?.items.isEmpty == false ? ShopReceipt.unpricedNote(unpricedCount) : nil
        return [text, note].compactMap { $0 }.joined(separator: "\n")
    }

    var canShare: Bool {
        state.value != nil
    }

    /// Why some of what is on screen is saved data that could not be refreshed.
    var refreshFailure: LoadError? {
        refreshes.failure
    }

    var allItemsChecked: Bool {
        state.value?.allChecked ?? false
    }

    var retailerDisplayName: String {
        ShopRetailers.displayName(selectedRetailer ?? state.value?.retailer ?? .other)
    }

    func load() async {
        guard !hasLoaded else {
            await refresh()
            return
        }
        hasLoaded = true
        await reloadAll(isInitial: true)
    }

    func refresh() async {
        await reloadAll(isInitial: false)
    }

    func dismissNotice() {
        notice = nil
    }

    func noteCopied() {
        notice = ShopNotice(kind: .success, title: "List copied")
    }

    /// A notice hidden behind the status is out of date once the status goes, so it goes too.
    private func forgetRepeatedNotice() {
        if notice?.repeatsStatus == true && syncStatus == nil && refreshFailure == nil {
            notice = nil
        }
    }

    func searchURL(for item: ShopItem) -> URL? {
        guard let retailer = selectedRetailer ?? state.value?.retailer else { return nil }
        return ShopRetailers.searchURL(retailer: retailer, itemName: item.name)
    }

    func toggle(itemID: String) async {
        guard case .content(var list, let stale) = state,
              let item = list.item(id: itemID),
              !busyItemIDs.contains(itemID)
        else {
            return
        }
        let newChecked = !item.checked
        var updatedItem = item
        updatedItem.checked = newChecked
        updatedItem.version = item.version + 1
        list.replace(updatedItem)
        state = .content(list, isStale: stale)
        busyItemIDs.insert(itemID)
        defer { busyItemIDs.remove(itemID) }
        toggleTrigger += 1
        if newChecked && list.allChecked {
            completionTrigger += 1
        }
        let result = await service.updateItem(
            listId: list.id,
            itemId: itemID,
            body: GroceryItemUpdateBody(version: item.version, checked: newChecked)
        )
        switch result {
        case .success(let serverItem):
            pendingEdits.removeValue(forKey: itemID)
            pendingCount = pendingEdits.count
            apply(serverItem)
        case .offline:
            pendingEdits[itemID] = newChecked
            pendingCount = pendingEdits.count
            notice = ShopNotice(
                kind: .warning,
                title: "Saved on this phone",
                message: "Ticked items will sync when you're back online.",
                repeatsStatus: true
            )
        case .failure(let error):
            revert(itemID: itemID, checked: item.checked)
            notice = ShopNotice(
                kind: .error,
                title: "Couldn't save that tick",
                message: error.message
            )
        }
    }

    func changeRetailer(_ retailer: Retailer) async {
        guard let current = state.value else { return }
        if selectedRetailer == retailer && current.retailer == retailer {
            return
        }
        let previousSelected = selectedRetailer
        let previousListRetailer = current.retailer
        selectedRetailer = retailer
        updateListRetailer(retailer)
        let result = await service.updateList(
            id: current.id,
            body: GroceryListUpdateBody(retailer: retailer)
        )
        switch result {
        case .success(let updated):
            let merged = applyPending(to: updated)
            state = merged.items.isEmpty ? .empty : .content(merged, isStale: false)
            selectedRetailer = merged.retailer ?? retailer
            // The chosen chip says it; a toast would only sit over the list.
            notice = nil
        case .offline:
            selectedRetailer = previousSelected ?? previousListRetailer
            updateListRetailer(previousListRetailer)
            notice = ShopNotice(
                kind: .warning,
                title: "You're offline",
                message: "The retailer can be changed when you're back online."
            )
        case .failure(let error):
            selectedRetailer = previousSelected ?? previousListRetailer
            updateListRetailer(previousListRetailer)
            notice = ShopNotice(
                kind: .error,
                title: "Couldn't change retailer",
                message: error.message
            )
        }
    }

    /// Adds the item to the pantry and ticks it off the list.
    func alreadyHave(itemID: String) async {
        guard let item = state.value?.item(id: itemID), !busyItemIDs.contains(itemID) else {
            return
        }
        busyItemIDs.insert(itemID)
        let result = await service.createPantryItem(
            PantryItemCreateBody(
                name: item.name,
                quantity: item.quantity,
                unit: item.unit,
                expiresOn: nil
            )
        )
        busyItemIDs.remove(itemID)
        switch result {
        case .success:
            let pantryNotice = ShopNotice(
                kind: .success,
                title: "Added \(item.name) to your pantry"
            )
            notice = pantryNotice
            if !item.checked {
                await toggle(itemID: itemID)
                if let tickNotice = notice, tickNotice != pantryNotice {
                    notice = ShopNotice(
                        kind: tickNotice.kind,
                        title: pantryNotice.title,
                        message: tickNotice.message
                    )
                } else {
                    notice = pantryNotice
                }
            }
        case .offline:
            notice = ShopNotice(
                kind: .warning,
                title: "You're offline",
                message: "Pantry items can be added when you're back online."
            )
        case .failure(let error):
            notice = ShopNotice(
                kind: .error,
                title: "Couldn't add to pantry",
                message: error.message
            )
        }
    }

    private func apply(_ serverItem: ShopItem) {
        guard case .content(var list, let stale) = state else { return }
        list.replace(serverItem)
        state = .content(list, isStale: stale)
    }

    private func revert(itemID: String, checked: Bool) {
        guard case .content(var list, let stale) = state,
              var item = list.item(id: itemID)
        else {
            return
        }
        item.checked = checked
        list.replace(item)
        state = .content(list, isStale: stale)
    }

    private func updateListRetailer(_ retailer: Retailer?) {
        guard case .content(var list, let stale) = state else { return }
        list.retailer = retailer
        state = .content(list, isStale: stale)
    }
}
