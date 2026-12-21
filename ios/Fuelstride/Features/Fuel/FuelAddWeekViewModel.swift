import Foundation
import FuelstrideKit
import Observation

/// Adds the active meal plan's week to a new grocery list.
@MainActor
@Observable
final class FuelAddWeekViewModel {
    let services: FuelServices
    let plan: FuelWeekSummary
    private let onChanged: FuelChangeHandler?

    private(set) var state: FuelAddWeekState

    init(
        services: FuelServices,
        plan: FuelWeekSummary,
        onChanged: FuelChangeHandler? = nil,
        initialState: FuelAddWeekState? = nil
    ) {
        self.services = services
        self.plan = plan
        self.onChanged = onChanged
        if let initialState {
            self.state = initialState
        } else if plan.mealCount == 0 {
            self.state = .empty
        } else {
            self.state = .ready(plan)
        }
    }

    func add() async {
        guard case .ready(let summary) = state else { return }
        state = .adding(summary)
        let body = GroceryListCreateBody(
            title: summary.title,
            mealPlanId: summary.mealPlanId,
            retailer: nil
        )
        let result = await services.grocery.createList(body)
        switch result {
        case .success(let list):
            onChanged?()
            state = .added(list)
        case .offline:
            state = .error(.offline)
        case .failure(let error):
            state = .error(.api(error.message))
        }
    }

    func retry() async {
        guard case .error = state else { return }
        if plan.mealCount == 0 {
            state = .empty
            return
        }
        state = .ready(plan)
        await add()
    }
}
