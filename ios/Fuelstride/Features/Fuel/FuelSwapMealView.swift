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
        .fuelStaleToast(isStale)
        .energy(.fuel)
        .navigationTitle("Swap meal")
        .navigationBarTitleDisplayMode(.inline)
        .task { await model.loadIfNeeded() }
    }

    private var isStale: Bool {
        if case .content(_, true) = model.state {
            return true
        }
        return false
    }

    @ViewBuilder
    private var swapContent: some View {
        VStack(alignment: .leading, spacing: GeneratedTokens.Spacing.sm) {
            Text(FuelCalendar.displayDate(model.date), role: .eyebrow, colorRole: .tertiary)
            Statement("Swap \(model.slot.fuelTitle.lowercased()).")
        }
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
        case .content(let content, _):
            recipeList(content)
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
    private func recipeList(_ content: FuelSwapContent) -> some View {
        FuelSectionHeader(title: "Choose a recipe")
        VStack(alignment: .leading, spacing: GeneratedTokens.Spacing.md) {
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
        Ticket(
            eyebrow: "Your swap",
            title: content.recipes.first { $0.id == model.selectedRecipeId }?.title ?? "Pick a recipe above",
            accent: .fuel,
            acceptTitle: "Swap this meal",
            secondaryTitle: nil,
            onAccept: { Task { await model.confirmSwap() } },
            summary: { servingsControl }
        )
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

/// One selectable recipe: its cover, title and energy.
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
        SwiftUI.Button(action: onSelect) {
            FuelCoverCard {
                FuelCover(recipeId: option.id, ingredients: option.ingredients ?? [])
            } details: {
                VStack(alignment: .leading, spacing: GeneratedTokens.Spacing.xs) {
                    if option.isCurrent {
                        Text("Current recipe", role: .eyebrow, colorRole: .tertiary)
                    }
                    Text(option.title, role: .headlineSmall)
                        .multilineTextAlignment(.leading)
                    Text(details, role: .bodySmall, colorRole: .onSurfaceVariant)
                        .multilineTextAlignment(.leading)
                    HStack(spacing: GeneratedTokens.Spacing.sm) {
                        Text("\(energy.value) \(energy.unit)", role: .titleLarge, monospacedDigits: true)
                        Spacer(minLength: 0)
                        if isSelected {
                            Icon(.check, size: 22, colorRole: .onTertiaryContainer)
                                .frame(width: 44, height: 44)
                                .background { ScallopShape().fill(scheme.containerColor(.fuel)) }
                        }
                    }
                    .frame(minHeight: 44)
                }
            }
            .overlay {
                if isSelected {
                    ShapeScale.lg.roundedRectangle.stroke(scheme.accentColor(.fuel), lineWidth: 3)
                }
            }
        }
        .buttonStyle(PressedButtonStyle())
        .accessibilityLabel(accessibilityLabel)
        .accessibilityAddTraits(isSelected ? .isSelected : [])
    }

    private var details: String {
        var parts = [FuelFormat.minutes(option.timeMinutes)]
        if !option.tags.isEmpty {
            parts.append(option.tags.joined(separator: ", "))
        }
        return parts.joined(separator: " · ")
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
