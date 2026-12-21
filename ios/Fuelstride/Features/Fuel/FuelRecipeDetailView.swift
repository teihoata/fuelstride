import FuelstrideDesign
import FuelstrideKit
import SwiftUI

/// One recipe with serving scaling, steps and nutrition per serving.
struct FuelRecipeDetailView: View {
    @State private var model: FuelRecipeDetailViewModel

    init(
        services: FuelServices,
        recipeId: String,
        servings: Double = 1,
        energyUnit: EnergyUnit = .kJ
    ) {
        _model = State(initialValue: FuelRecipeDetailViewModel(
            services: services,
            recipeId: recipeId,
            servings: servings,
            energyUnit: energyUnit
        ))
    }

    init(model: FuelRecipeDetailViewModel) {
        _model = State(initialValue: model)
    }

    var body: some View {
        Screen {
            switch model.state {
            case .loading:
                FuelLoadingSection(label: "Loading recipe")
            case .content(let detail, let isStale):
                content(detail, isStale: isStale)
            case .empty:
                EmptyState(
                    title: "Recipe not found",
                    message: "This recipe is not available any more.",
                    systemImage: .fuel
                )
            case .error(let error):
                FuelErrorView(error: error) {
                    Task { await model.load() }
                }
            }
        }
        .navigationTitle(navigationTitle)
        .task { await model.loadIfNeeded() }
    }

    private var navigationTitle: String {
        if case .content(let detail, _) = model.state {
            return detail.title
        }
        return "Recipe"
    }

    private var servingBinding: Binding<Int> {
        Binding(
            get: { model.servings },
            set: { model.setServings($0) }
        )
    }

    @ViewBuilder
    private func content(_ detail: FuelRecipeDetailModel, isStale: Bool) -> some View {
        if isStale {
            FuelStaleBanner()
        }
        header(detail)
        servingsControl
        ingredientsSection(detail)
        stepsSection(detail)
        nutritionSection(detail)
    }

    private func header(_ detail: FuelRecipeDetailModel) -> some View {
        Card {
            VStack(alignment: .leading, spacing: GeneratedTokens.Spacing.sm) {
                HStack(spacing: GeneratedTokens.Spacing.xs) {
                    Icon(.time, size: 16, colorRole: .onSurfaceVariant)
                    Text(detail.timeText, role: .bodyMedium, colorRole: .onSurfaceVariant)
                }
                if !detail.recipe.tags.isEmpty {
                    Text(detail.recipe.tags.joined(separator: " · "), role: .labelLarge, colorRole: .onSurfaceVariant)
                }
                Text(
                    "As written: \(FuelFormat.servings(Double(detail.baseServings)))",
                    role: .bodySmall,
                    colorRole: .onSurfaceVariant
                )
            }
        }
    }

    private var servingsControl: some View {
        VStack(alignment: .leading, spacing: GeneratedTokens.Spacing.xs) {
            Stepper(
                "Servings",
                value: servingBinding,
                in: FuelRecipeDetailViewModel.servingRange
            )
            Text(
                "Ingredients are scaled for \(FuelFormat.servings(Double(model.servings))).",
                role: .bodySmall,
                colorRole: .onSurfaceVariant
            )
        }
    }

    @ViewBuilder
    private func ingredientsSection(_ detail: FuelRecipeDetailModel) -> some View {
        FuelSectionHeader(title: "Ingredients")
        Card {
            VStack(alignment: .leading, spacing: GeneratedTokens.Spacing.sm) {
                ForEach(detail.scaledIngredients(servings: model.servings)) { ingredient in
                    HStack(alignment: .firstTextBaseline, spacing: GeneratedTokens.Spacing.md) {
                        Text(ingredient.name, role: .bodyLarge)
                        Spacer(minLength: GeneratedTokens.Spacing.sm)
                        Text(
                            ingredient.amount,
                            role: .bodyLarge,
                            colorRole: .onSurfaceVariant,
                            monospacedDigits: true
                        )
                    }
                    .accessibilityElement(children: .combine)
                }
            }
        }
    }

    @ViewBuilder
    private func stepsSection(_ detail: FuelRecipeDetailModel) -> some View {
        FuelSectionHeader(title: "Steps")
        Card {
            VStack(alignment: .leading, spacing: GeneratedTokens.Spacing.md) {
                ForEach(detail.recipe.steps.indices, id: \.self) { index in
                    HStack(alignment: .top, spacing: GeneratedTokens.Spacing.sm) {
                        Text(
                            "\(index + 1)",
                            role: .labelLarge,
                            colorRole: .primary,
                            monospacedDigits: true
                        )
                        Text(detail.recipe.steps[index], role: .bodyMedium)
                    }
                }
            }
        }
    }

    @ViewBuilder
    private func nutritionSection(_ detail: FuelRecipeDetailModel) -> some View {
        FuelSectionHeader(title: "Nutrition per serving")
        let nutrition = detail.recipe.perServing
        MacroBar(
            proteinG: nutrition.proteinG,
            carbsG: nutrition.carbsG,
            fatG: nutrition.fatG
        )
        nutritionGrid(nutrition, energyUnit: detail.energyUnit)
    }

    private func nutritionGrid(_ nutrition: Nutrition, energyUnit: EnergyUnit) -> some View {
        let energy = FuelFormat.energy(nutrition.energyKJ, unit: energyUnit)
        let fibre = FuelFormat.grams(nutrition.fibreG)
        return LazyVGrid(
            columns: [GridItem(.adaptive(minimum: 150), spacing: GeneratedTokens.Spacing.sm)],
            alignment: .leading,
            spacing: GeneratedTokens.Spacing.sm
        ) {
            MetricTile("Energy", value: energy.value, unit: energy.unit, systemImage: .energy, colorRole: .tertiary)
            MetricTile("Fibre", value: fibre.value, unit: fibre.unit, systemImage: .fibre, colorRole: .primary)
        }
    }
}
