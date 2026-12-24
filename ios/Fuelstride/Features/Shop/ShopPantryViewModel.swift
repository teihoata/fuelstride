import Foundation
import FuelstrideKit
import Observation

/// The pantry: add, edit and remove items. Pantry writes go straight to the API;
/// when offline the screen says so and leaves the list as it was.
@MainActor
@Observable
final class ShopPantryViewModel {
    @ObservationIgnored private let service: any ShopService

    private(set) var state: ShopLoadState<[ShopPantryItem]>
    var notice: ShopNotice?
    var refreshes = RefreshTracker()
    var formError: String?

    init(service: any ShopService, state: ShopLoadState<[ShopPantryItem]> = .loading) {
        self.service = service
        self.state = state
    }

    var items: [ShopPantryItem] {
        state.value ?? []
    }

    /// Why the pantry on screen is saved data that could not be refreshed.
    var refreshFailure: LoadError? {
        refreshes.failure
    }

    func load() async {
        refreshes = RefreshTracker()
        for await loadable in service.pantry() {
            if refreshes.record("pantry", loadable) { continue }
            switch loadable {
            case .loading, .refreshFailed:
                if !state.hasContent {
                    state = .loading
                }
            case .content(let items, let stale):
                state = items.isEmpty ? .empty : .content(items, isStale: stale)
            case .empty:
                state = .empty
            case .error(let error):
                if error.isNotFound {
                    state = .empty
                } else if !state.hasContent {
                    state = .error(shopLoadError(error))
                }
            }
        }
    }

    func add(
        name: String,
        quantityText: String,
        unit: QuantityUnit,
        expiresOn: String?
    ) async -> Bool {
        guard let body = validatedBody(
            name: name,
            quantityText: quantityText,
            unit: unit,
            expiresOn: expiresOn
        ) else {
            return false
        }
        let result = await service.createPantryItem(body)
        switch result {
        case .success(let item):
            append(item)
            notice = ShopNotice(kind: .success, title: "Added \(item.name) to your pantry")
            return true
        case .offline:
            notice = ShopNotice(
                kind: .warning,
                title: "You're offline",
                message: "Pantry items can be added when you're back online."
            )
            return false
        case .failure(let error):
            notice = ShopNotice(
                kind: .error,
                title: "Couldn't add that item",
                message: error.message
            )
            return false
        }
    }

    func update(
        id: String,
        name: String,
        quantityText: String,
        unit: QuantityUnit,
        expiresOn: String?
    ) async -> Bool {
        let validated = validatedBody(
            name: name,
            quantityText: quantityText,
            unit: unit,
            expiresOn: expiresOn
        )
        guard let validated else { return false }
        let body = PantryItemUpdateBody(
            name: validated.name,
            quantity: validated.quantity,
            unit: validated.unit,
            expiresOn: validated.expiresOn
        )
        let result = await service.updatePantryItem(id: id, body: body)
        switch result {
        case .success(let item):
            replace(item)
            notice = ShopNotice(kind: .success, title: "Updated \(item.name)")
            return true
        case .offline:
            notice = ShopNotice(
                kind: .warning,
                title: "You're offline",
                message: "Pantry items can be edited when you're back online."
            )
            return false
        case .failure(let error):
            notice = ShopNotice(
                kind: .error,
                title: "Couldn't update that item",
                message: error.message
            )
            return false
        }
    }

    func remove(id: String) async -> Bool {
        let result = await service.deletePantryItem(id: id)
        switch result {
        case .success:
            removeItem(id: id)
            notice = ShopNotice(kind: .success, title: "Removed from pantry")
            return true
        case .offline:
            notice = ShopNotice(
                kind: .warning,
                title: "You're offline",
                message: "Pantry items can be removed when you're back online."
            )
            return false
        case .failure(let error):
            notice = ShopNotice(
                kind: .error,
                title: "Couldn't remove that item",
                message: error.message
            )
            return false
        }
    }

    func dismissNotice() {
        notice = nil
    }

    func clearFormError() {
        formError = nil
    }

    private func validatedBody(
        name: String,
        quantityText: String,
        unit: QuantityUnit,
        expiresOn: String?
    ) -> PantryItemCreateBody? {
        let trimmed = name.trimmingCharacters(in: .whitespacesAndNewlines)
        guard !trimmed.isEmpty else {
            formError = "Enter a name for the pantry item."
            return nil
        }
        guard let quantity = ShopParsing.decimal(quantityText), quantity >= 0 else {
            formError = "Enter a quantity of zero or more."
            return nil
        }
        let trimmedExpiry = expiresOn?.trimmingCharacters(in: .whitespacesAndNewlines)
        let expiry: String?
        if let trimmedExpiry, !trimmedExpiry.isEmpty {
            guard (try? Formatters.formatDate(trimmedExpiry)) != nil else {
                formError = "Enter the expiry date as YYYY-MM-DD."
                return nil
            }
            expiry = trimmedExpiry
        } else {
            expiry = nil
        }
        formError = nil
        return PantryItemCreateBody(
            name: trimmed,
            quantity: quantity,
            unit: unit,
            expiresOn: expiry
        )
    }

    private func append(_ item: ShopPantryItem) {
        if case .content(var items, let stale) = state {
            items.append(item)
            state = .content(items, isStale: stale)
        } else {
            state = .content([item], isStale: false)
        }
    }

    private func replace(_ item: ShopPantryItem) {
        guard case .content(var items, let stale) = state else {
            state = .content([item], isStale: false)
            return
        }
        if let index = items.firstIndex(where: { $0.id == item.id }) {
            items[index] = item
        } else {
            items.append(item)
        }
        state = .content(items, isStale: stale)
    }

    private func removeItem(id: String) {
        guard case .content(var items, let stale) = state else { return }
        items.removeAll { $0.id == id }
        state = items.isEmpty ? .empty : .content(items, isStale: stale)
    }
}
