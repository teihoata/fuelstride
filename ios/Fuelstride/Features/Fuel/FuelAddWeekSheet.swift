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
        .energy(.fuel)
    }

    private func readyView(_ summary: FuelWeekSummary) -> some View {
        Ticket(
            eyebrow: "Grocery list",
            title: summary.title,
            accent: .fuel,
            acceptTitle: "Add to grocery list",
            secondaryTitle: nil,
            onAccept: { Task { await model.add() } },
            summary: {
                Text(
                    "One list from the \(summary.mealCount) meals in this week, "
                        + "minus what's already in your pantry.",
                    role: .bodyLarge
                )
            }
        )
    }

    @ViewBuilder
    private func addingView(_ summary: FuelWeekSummary) -> some View {
        Text(summary.title, role: .eyebrow, colorRole: .tertiary)
        Statement("Building your list.")
        Text(
            "The week's ingredients are going into a grocery list.",
            role: .bodyLarge,
            colorRole: .onSurfaceVariant
        )
        FuelLoadingSection(label: "Building your grocery list")
    }

    private func addedView(_ list: GroceryList) -> some View {
        EmptyState(
            title: "On the list",
            message: "\(list.title) is ready in Shop.",
            systemImage: .success,
            actionTitle: "Done",
            action: onClose
        )
    }

    private var emptyView: some View {
        EmptyState(
            title: "No meals to add",
            message: "Generate a meal plan with meals before adding it to a grocery list.",
            systemImage: .groceryList
        )
    }
}
