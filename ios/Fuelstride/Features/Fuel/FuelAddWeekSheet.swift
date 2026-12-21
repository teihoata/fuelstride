import FuelstrideDesign
import FuelstrideKit
import SwiftUI

/// The sheet that adds the active meal plan's week to a new grocery list.
struct FuelAddWeekSheet: View {
    @State private var model: FuelAddWeekViewModel
    private let onClose: () -> Void

    init(
        services: FuelServices,
        plan: FuelWeekSummary,
        onClose: @escaping () -> Void,
        onChanged: FuelChangeHandler? = nil
    ) {
        _model = State(initialValue: FuelAddWeekViewModel(
            services: services,
            plan: plan,
            onChanged: onChanged
        ))
        self.onClose = onClose
    }

    init(model: FuelAddWeekViewModel, onClose: @escaping () -> Void = {}) {
        _model = State(initialValue: model)
        self.onClose = onClose
    }

    var body: some View {
        Sheet("Add to grocery list", onClose: onClose) {
            switch model.state {
            case .ready(let summary):
                readyView(summary)
            case .adding(let summary):
                addingView(summary)
            case .added(let list):
                addedView(list)
            case .empty:
                emptyView
            case .error(let error):
                FuelErrorView(error: error) {
                    Task { await model.retry() }
                }
            }
        }
    }

    @ViewBuilder
    private func readyView(_ summary: FuelWeekSummary) -> some View {
        Text(summary.title, role: .titleLarge)
            .accessibilityAddTraits(.isHeader)
        Text(
            "Fuelstride will build one grocery list from the \(summary.mealCount) "
                + "meals in this week, minus what's already in your pantry.",
            role: .bodyMedium,
            colorRole: .onSurfaceVariant
        )
        Button("Add to grocery list", variant: .filled, fillsWidth: true) {
            Task { await model.add() }
        }
    }

    @ViewBuilder
    private func addingView(_ summary: FuelWeekSummary) -> some View {
        Text(summary.title, role: .titleLarge)
            .accessibilityAddTraits(.isHeader)
        FuelLoadingSection(label: "Building your grocery list")
        Text(
            "Fuelstride is putting the week's ingredients into a grocery list.",
            role: .bodyMedium,
            colorRole: .onSurfaceVariant
        )
    }

    @ViewBuilder
    private func addedView(_ list: GroceryList) -> some View {
        Banner(
            "Added to your grocery list",
            message: "\(list.title) is ready in Shop.",
            kind: .success
        )
        Button("Done", variant: .filled, fillsWidth: true, action: onClose)
    }

    private var emptyView: some View {
        EmptyState(
            title: "No meals to add",
            message: "Generate a meal plan with meals before adding it to a grocery list.",
            systemImage: .groceryList
        )
    }
}
