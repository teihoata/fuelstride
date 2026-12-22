import Foundation
import FuelstrideKit

extension ShopListViewModel {
    // MARK: - Loading

    func reloadAll(isInitial: Bool) async {
        isRefreshing = !isInitial
        defer { isRefreshing = false }
        await reconcilePendingFromOutbox()
        if !pendingEdits.isEmpty {
            await flushPending()
        }
        if listID == nil {
            if isInitial {
                state = .loading
                estimateState = .loading
                retailersState = .loading
            }
            await resolveList()
        } else if let listID {
            await loadList(id: listID)
        }
        if let listID {
            await loadEstimate(listID: listID)
        } else {
            estimateState = .empty
        }
        await loadRetailers()
    }

    private func resolveList() async {
        for await loadable in service.lists() {
            switch loadable {
            case .loading:
                if !state.hasContent {
                    state = .loading
                }
            case .content(let page, let stale):
                guard let first = page.lists.first else {
                    state = .empty
                    continue
                }
                listID = first.id
                let merged = applyPending(to: first)
                state = merged.items.isEmpty ? .empty : .content(merged, isStale: stale)
                if selectedRetailer == nil {
                    selectedRetailer = merged.retailer
                }
            case .empty:
                state = .empty
                listID = nil
            case .error(let error):
                state = .error(shopLoadError(error))
            }
        }
        if let listID {
            await loadList(id: listID)
        }
    }

    private func loadList(id: String) async {
        for await loadable in service.list(id: id) {
            switch loadable {
            case .loading:
                if !state.hasContent {
                    state = .loading
                }
            case .content(let list, let stale):
                let merged = applyPending(to: list)
                state = merged.items.isEmpty ? .empty : .content(merged, isStale: stale)
                if selectedRetailer == nil {
                    selectedRetailer = merged.retailer
                }
            case .empty:
                state = .empty
            case .error(let error):
                if state.hasContent {
                    notice = ShopNotice(kind: .warning, title: "Showing saved list", repeatsStatus: true)
                } else {
                    state = .error(shopLoadError(error))
                }
            }
        }
    }

    private func loadEstimate(listID: String) async {
        if !estimateState.hasContent {
            estimateState = .loading
        }
        for await loadable in service.estimate(listId: listID) {
            switch loadable {
            case .loading:
                if !estimateState.hasContent {
                    estimateState = .loading
                }
            case .content(let estimate, let stale):
                estimateState = .content(estimate, isStale: stale)
            case .empty:
                estimateState = .empty
            case .error(let error):
                if !estimateState.hasContent {
                    estimateState = .error(shopLoadError(error))
                }
            }
        }
    }

    private func loadRetailers() async {
        if !retailersState.hasContent {
            retailersState = .loading
        }
        for await loadable in service.retailers() {
            switch loadable {
            case .loading:
                if !retailersState.hasContent {
                    retailersState = .loading
                }
            case .content(let retailers, let stale):
                retailersState = .content(retailers, isStale: stale)
                if selectedRetailer == nil {
                    selectedRetailer = state.value?.retailer ?? retailers.first
                }
            case .empty:
                retailersState = .empty
            case .error(let error):
                if !retailersState.hasContent {
                    retailersState = .error(shopLoadError(error))
                }
            }
        }
    }

    // MARK: - Offline merge

    private func reconcilePendingFromOutbox() async {
        let items: [OutboxItem]
        do {
            items = try await service.pendingOutboxItems()
        } catch {
            return
        }
        var edits: [String: Bool] = [:]
        for item in items {
            guard let edit = Self.pendingEdit(from: item, listID: listID) else { continue }
            edits[edit.itemID] = edit.checked
        }
        if pendingEdits.isEmpty || !edits.isEmpty {
            pendingEdits = edits
        } else {
            pendingEdits = [:]
        }
        pendingCount = pendingEdits.count
    }

    private func flushPending() async {
        let result = await service.flushOutbox()
        if result.remaining == 0 {
            if result.sent > 0 {
                pendingEdits = [:]
            } else if (try? await service.pendingOutboxItems()) != nil {
                await reconcilePendingFromOutbox()
            }
        } else {
            await reconcilePendingFromOutbox()
        }
        pendingCount = pendingEdits.count
        if result.stoppedOffline {
            notice = ShopNotice(
                kind: .warning,
                title: "Saved on this phone",
                message: "Ticked items will sync when you're back online.",
                repeatsStatus: true
            )
        } else if let error = result.error, result.remaining > 0 {
            notice = ShopNotice(
                kind: .error,
                title: "Couldn't sync changes",
                message: error.message
            )
        } else if result.sent > 0 {
            notice = ShopNotice(
                kind: .success,
                title: result.sent == 1 ? "1 change synced" : "\(result.sent) changes synced"
            )
        }
    }

    private static func pendingEdit(
        from item: OutboxItem,
        listID: String?
    ) -> (itemID: String, checked: Bool)? {
        let parts = item.path.split(separator: "/")
        guard parts.count == 5,
              parts[0] == "v1",
              parts[1] == "grocery-lists",
              parts[3] == "items"
        else {
            return nil
        }
        let pathListID = String(parts[2])
        if let listID, pathListID != listID {
            return nil
        }
        guard let bodyData = item.body,
              let body = try? JSONDecoder().decode(GroceryItemUpdateBody.self, from: bodyData),
              let checked = body.checked
        else {
            return nil
        }
        return (itemID: String(parts[4]), checked: checked)
    }

    func applyPending(to list: ShopListData) -> ShopListData {
        guard !pendingEdits.isEmpty else { return list }
        var merged = list
        merged.items = merged.items.map { item in
            guard let checked = pendingEdits[item.id] else { return item }
            var edited = item
            edited.checked = checked
            return edited
        }
        return merged
    }

}

func shopLoadError(_ error: LoadError) -> ShopLoadError {
    switch error {
    case .offline: .offline
    case .api(let apiError): .server(apiError.message)
    }
}
