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
        screen
            .energy(.fuel)
            .fuelNavigation(navigationTitle, overHero: showsHero)
            .task { await model.loadIfNeeded() }
    }

    private var showsHero: Bool {
        if case .content = model.state {
            return true
        }
        return false
    }

    @ViewBuilder
    private var screen: some View {
        switch model.state {
        case .loading:
            Screen {
                FuelLoadingSection(label: "Loading recipe")
            }
        case .content(let detail, _):
            Screen {
                FuelRecipeHero(detail: detail)
            } content: {
                content(detail)
            }
            .fuelRefreshNotice(model.refreshFailure) {
                Task { await model.load() }
            }
        case .empty:
            Screen {
                EmptyState(
                    title: "Recipe not found",
                    message: "This recipe is not available any more.",
                    systemImage: .fuel
                )
            }
        case .error(let error):
            Screen {
                FuelErrorView(error: error) {
                    Task { await model.load() }
                }
            }
        }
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
    private func content(_ detail: FuelRecipeDetailModel) -> some View {
        servingsControl(detail)
        ingredientsSection(detail)
        stepsSection(detail)
        nutritionSection(detail)
    }

    private func servingsControl(_ detail: FuelRecipeDetailModel) -> some View {
        VStack(alignment: .leading, spacing: GeneratedTokens.Spacing.xs) {
            Stepper(
                "Servings",
                value: servingBinding,
                in: model.servingRange
            )
            Text(
                "Scaled for \(FuelFormat.servings(Double(model.servings))). "
                    + "As written: \(FuelFormat.servings(Double(detail.baseServings))).",
                role: .bodySmall,
                colorRole: .onSurfaceVariant
            )
        }
    }

    @ViewBuilder
    private func ingredientsSection(_ detail: FuelRecipeDetailModel) -> some View {
        FuelSectionHeader(title: "Ingredients")
        ReceiptList(
            sections: [
                ReceiptSection(
                    id: "ingredients",
                    title: "For \(FuelFormat.servings(Double(model.servings)))",
                    lines: detail.scaledIngredients(servings: model.servings).map { ingredient in
                        ReceiptLine(
                            id: String(ingredient.id),
                            name: ingredient.name,
                            quantity: ingredient.amount,
                            price: ""
                        )
                    }
                )
            ],
            showsCheckboxes: false
        )
    }

    @ViewBuilder
    private func stepsSection(_ detail: FuelRecipeDetailModel) -> some View {
        FuelSectionHeader(title: "Steps")
        VStack(alignment: .leading, spacing: GeneratedTokens.Spacing.xl) {
            ForEach(detail.recipe.steps.indices, id: \.self) { index in
                HStack(alignment: .top, spacing: GeneratedTokens.Spacing.lg) {
                    Text("\(index + 1)", role: .statement, colorRole: .tertiary, monospacedDigits: true)
                        .fixedSize()
                    Text(detail.recipe.steps[index], role: .titleLarge)
                        .fixedSize(horizontal: false, vertical: true)
                        .padding(.top, GeneratedTokens.Spacing.sm)
                }
                .accessibilityElement(children: .combine)
            }
        }
    }

    @ViewBuilder
    private func nutritionSection(_ detail: FuelRecipeDetailModel) -> some View {
        FuelSectionHeader(title: "Nutrition per serving")
        let nutrition = detail.recipe.perServing
        PlateRing(
            proteinG: nutrition.proteinG,
            carbsG: nutrition.carbsG,
            fatG: nutrition.fatG,
            kilojoules: FuelFormat.displayEnergy(nutrition.energyKJ, unit: detail.energyUnit),
            unit: detail.energyUnit == .kJ ? "kJ" : "kcal",
            size: 240,
            thickness: 24
        )
        .frame(maxWidth: .infinity)
        FuelMacroKey(
            items: FuelMacroKey.macros(
                proteinG: nutrition.proteinG,
                carbsG: nutrition.carbsG,
                fatG: nutrition.fatG
            ) + [FuelMacroKey.Item(label: "Fibre", value: FuelMacroKey.grams(nutrition.fibreG), macro: nil)]
        )
    }
}

/// The recipe's cover, full bleed, with its title on it.
struct FuelRecipeHero: View {
    let detail: FuelRecipeDetailModel

    @Environment(\.heroTopInset) private var topInset

    var body: some View {
        VStack(alignment: .leading, spacing: 0) {
            Spacer(minLength: topInset + 150)
            VStack(alignment: .leading, spacing: GeneratedTokens.Spacing.sm) {
                Text(eyebrow, role: .eyebrow)
                Statement(detail.title)
            }
            .padding(GeneratedTokens.Spacing.screenGutter)
            .frame(maxWidth: .infinity, alignment: .leading)
            .background { shade(from: Legibility.coverTitleShade, to: 0.7) }
            .background(alignment: .top) {
                shade(from: 0, to: Legibility.coverTitleShade)
                    .frame(height: 80)
                    .offset(y: -80)
            }
        }
        .background { FuelCover(recipeId: detail.recipe.id, ingredients: detail.recipe.ingredients) }
        .onFieldContent()
        .accessibilityElement(children: .contain)
    }

    private var eyebrow: String {
        ([detail.timeText] + detail.recipe.tags.map(RecipeTagText.text)).joined(separator: " · ")
    }

    private func shade(from top: Double, to bottom: Double) -> some View {
        LinearGradient(
            colors: [Color.black.opacity(top), Color.black.opacity(bottom)],
            startPoint: .top,
            endPoint: .bottom
        )
        .accessibilityHidden(true)
    }
}
