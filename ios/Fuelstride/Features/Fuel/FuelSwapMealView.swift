import FuelstrideDesign
import FuelstrideKit
import SwiftUI

/// Searches recipes and swaps one meal in the active plan.
struct FuelSwapMealView: View {
    @Environment(\.dismiss) private var dismiss
    @State private var model: FuelSwapMealViewModel

    init(
        services: FuelServices,
        mealPlanId: String,
        date: String,
        slot: MealSlot,
        currentRecipeId: String,
        servings: Double = 1,
        energyUnit: EnergyUnit = .kJ,
        onChanged: FuelChangeHandler? = nil
    ) {
        _model = State(initialValue: FuelSwapMealViewModel(
            services: services,
            mealPlanId: mealPlanId,
            date: date,
            slot: slot,
            currentRecipeId: currentRecipeId,
            servings: servings,
            energyUnit: energyUnit,
            onChanged: onChanged
        ))
    }

    init(model: FuelSwapMealViewModel) {
        _model = State(initialValue: model)
    }

    var body: some View {
        Screen {
            switch model.state {
            case .saved:
                savedView
            default:
                swapContent
            }
        }
        .navigationTitle("Swap meal")
        .task { await model.loadIfNeeded() }
    }

    @ViewBuilder
    private var swapContent: some View {
        Text(
            "\(model.slot.fuelTitle) · \(FuelCalendar.displayDate(model.date))",
            role: .headlineSmall
        )
            .accessibilityAddTraits(.isHeader)
        searchControls
        stateContent
    }

    private var searchControls: some View {
        VStack(alignment: .leading, spacing: GeneratedTokens.Spacing.sm) {
            TextField(
                "Search recipes",
                text: Binding(
                    get: { model.searchText },
                    set: { model.searchText = $0 }
                ),
                prompt: "Recipe name",
                systemImage: .search
            )
            .onSubmit { Task { await model.search() } }
            Button("Search", variant: .tonal, fillsWidth: true) {
                Task { await model.search() }
            }
        }
    }

    @ViewBuilder
    private var stateContent: some View {
        switch model.state {
        case .loading:
            FuelLoadingSection(label: "Loading recipes")
        case .content(let content, let isStale):
            recipeList(content, isStale: isStale)
        case .empty:
            EmptyState(
                title: "No recipes found",
                message: "Try a different search, or clear the search to see every recipe.",
                systemImage: .search,
                actionTitle: "Clear search"
            ) {
                model.searchText = ""
                Task { await model.search() }
            }
        case .saving:
            FuelLoadingSection(label: "Saving the swap")
        case .saved:
            savedView
        case .error(let error):
            FuelErrorView(error: error) {
                Task { await model.load() }
            }
        }
    }

    @ViewBuilder
    private func recipeList(_ content: FuelSwapContent, isStale: Bool) -> some View {
        if isStale {
            FuelStaleBanner()
        }
        FuelSectionHeader(title: "Choose a recipe")
        VStack(alignment: .leading, spacing: GeneratedTokens.Spacing.sm) {
            ForEach(content.recipes) { option in
                FuelRecipeOptionRow(
                    option: option,
                    energyUnit: content.energyUnit,
                    isSelected: model.selectedRecipeId == option.id
                ) {
                    model.selectRecipe(option.id)
                }
            }
        }
        servingsControl
        Button("Swap this meal", variant: .filled, fillsWidth: true) {
            Task { await model.confirmSwap() }
        }
        .disabled(model.selectedRecipeId == nil)
    }

    private var servingsBinding: Binding<Int> {
        Binding(
            get: { model.servings },
            set: { model.setServings($0) }
        )
    }

    private var servingsControl: some View {
        Stepper(
            "Servings",
            value: servingsBinding,
            in: FuelSwapMealViewModel.servingRange
        )
    }

    private var savedView: some View {
        EmptyState(
            title: "Meal swapped",
            message: "The new recipe is in your plan for \(FuelCalendar.displayDate(model.date)).",
            systemImage: .success,
            actionTitle: "Back to Fuel"
        ) {
            dismiss()
        }
    }
}

/// One selectable recipe card in the swap list.
struct FuelRecipeOptionRow: View {
    let option: FuelRecipeOption
    let energyUnit: EnergyUnit
    let isSelected: Bool
    let onSelect: () -> Void

    @Environment(\.scheme) private var scheme

    private var energy: FuelMeasure {
        FuelFormat.energy(option.energyKJ, unit: energyUnit)
    }

    var body: some View {
        Button(action: onSelect) {
            Surface(level: isSelected ? .container : .low, shape: .lg) {
                HStack(alignment: .top, spacing: GeneratedTokens.Spacing.md) {
                    VStack(alignment: .leading, spacing: GeneratedTokens.Spacing.xs) {
                        Text(option.title, role: .titleMedium)
                        Text(
                            "\(FuelFormat.minutes(option.timeMinutes)) · \(energy.value) \(energy.unit) per serving",
                            role: .bodySmall,
                            colorRole: .onSurfaceVariant,
                            monospacedDigits: true
                        )
                        if !option.tags.isEmpty {
                            Text(option.tags.joined(separator: " · "), role: .labelSmall, colorRole: .onSurfaceVariant)
                        }
                        if option.isCurrent {
                            Text("Current recipe", role: .labelMedium, colorRole: .primary)
                        }
                    }
                    Spacer(minLength: GeneratedTokens.Spacing.sm)
                    if isSelected {
                        Icon(.check, size: 20, colorRole: .primary)
                    }
                }
            }
            .overlay {
                if isSelected {
                    ShapeScale.lg.roundedRectangle.stroke(scheme.color(.primary), lineWidth: 2)
                }
            }
        }
        .buttonStyle(PressedButtonStyle())
        .accessibilityLabel(accessibilityLabel)
        .accessibilityAddTraits(isSelected ? .isSelected : [])
    }

    private var accessibilityLabel: String {
        var parts = [option.title]
        parts.append(FuelFormat.minutes(option.timeMinutes))
        parts.append("\(energy.value) \(energy.unit) per serving")
        if option.isCurrent {
            parts.append("Current recipe")
        }
        return parts.joined(separator: ", ")
    }
}
