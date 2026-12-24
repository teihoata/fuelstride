import FuelstrideDesign
import FuelstrideKit
import SwiftUI

/// Under the hero: every target as a figure, and why the day is what it is.
struct FuelTargetsSection: View {
    let day: FuelDayModel

    var body: some View {
        VStack(alignment: .leading, spacing: GeneratedTokens.Spacing.md) {
            HStack(alignment: .firstTextBaseline) {
                Text("Targets", role: .eyebrow, colorRole: .tertiary)
                    .accessibilityAddTraits(.isHeader)
                Spacer(minLength: GeneratedTokens.Spacing.sm)
                Text(day.dateText, role: .labelLarge, colorRole: .onSurfaceVariant)
            }
            if let targets = day.targets {
                FuelMacroKey(items: items(targets))
                    .accessibilityElement(children: .ignore)
                    .accessibilityLabel(FuelHeroSummary.details(
                        proteinG: targets.proteinG,
                        carbsG: targets.carbsG,
                        fatG: targets.fatG,
                        fibreG: targets.fibreG,
                        fluidMl: targets.fluidMl
                    ))
            }
            if let title = day.dayTypeTitle, let explanation = day.dayTypeExplanation {
                VStack(alignment: .leading, spacing: GeneratedTokens.Spacing.xs) {
                    Text(title, role: .titleMedium)
                    Text(explanation, role: .bodyMedium, colorRole: .onSurfaceVariant)
                    Text(FuelCopy.weightUsed, role: .bodyMedium, colorRole: .onSurfaceVariant)
                }
                .accessibilityElement(children: .combine)
            }
        }
    }

    private func items(_ targets: NutritionTargets) -> [FuelMacroKey.Item] {
        FuelMacroKey.macros(proteinG: targets.proteinG, carbsG: targets.carbsG, fatG: targets.fatG) + [
            FuelMacroKey.Item(label: "Fibre", value: FuelMacroKey.grams(targets.fibreG), macro: nil),
            FuelMacroKey.Item(
                label: "Fluid",
                value: Formatters.formatFluid(millilitres: targets.fluidMl),
                macro: nil
            )
        ]
    }
}

/// One meal: its cover, the meal as an eyebrow, the recipe, its energy and Swap.
struct FuelMealCardView: View {
    let meal: FuelMealCard
    let day: FuelDayModel

    private var recipeRoute: FuelRoute {
        .recipe(FuelRecipeRoute(recipeId: meal.recipeId, servings: meal.cookServings, energyUnit: day.energyUnit))
    }

    private var swapRoute: FuelRoute {
        .swap(FuelSwapRoute(
            mealPlanId: day.plan.mealPlanId,
            date: day.selectedDate,
            slot: meal.slot,
            currentRecipeId: meal.recipeId,
            servings: meal.servings,
            energyUnit: day.energyUnit
        ))
    }

    var body: some View {
        let energy = FuelFormat.energy(meal.perServing.energyKJ, unit: day.energyUnit)
        FuelCoverCard {
            DesignLink(value: recipeRoute) {
                FuelCover(recipeId: meal.recipeId, ingredients: meal.ingredients ?? [])
            }
            .accessibilityHidden(true)
        } details: {
            VStack(alignment: .leading, spacing: GeneratedTokens.Spacing.sm) {
                DesignLink(value: recipeRoute) {
                    VStack(alignment: .leading, spacing: GeneratedTokens.Spacing.xs) {
                        Text(meal.slotTitle, role: .eyebrow, colorRole: .tertiary)
                        Text(meal.title, role: .headlineSmall)
                            .multilineTextAlignment(.leading)
                            .fixedSize(horizontal: false, vertical: true)
                        Text(details, role: .bodySmall, colorRole: .onSurfaceVariant)
                            .multilineTextAlignment(.leading)
                    }
                    .frame(maxWidth: .infinity, alignment: .leading)
                }
                ViewThatFits(in: .horizontal) {
                    HStack(spacing: GeneratedTokens.Spacing.sm) {
                        energyFigure(energy)
                        Spacer(minLength: GeneratedTokens.Spacing.sm)
                        swapLink
                    }
                    VStack(alignment: .leading, spacing: GeneratedTokens.Spacing.sm) {
                        energyFigure(energy)
                        swapLink
                    }
                }
            }
        }
    }

    private var details: String {
        var parts = [FuelFormat.servings(meal.servings), FuelFormat.minutes(meal.timeMinutes)]
        if !meal.tags.isEmpty {
            parts.append(meal.tags.joined(separator: ", "))
        }
        return parts.joined(separator: " · ")
    }

    /// Labelled, as on Android: beside "3 servings" a bare figure reads as the whole meal.
    private func energyFigure(_ energy: FuelMeasure) -> some View {
        VStack(alignment: .leading, spacing: 0) {
            Text("\(energy.value) \(energy.unit)", role: .titleLarge, monospacedDigits: true)
            Text("per serving", role: .labelSmall, colorRole: .onSurfaceVariant)
        }
        .fixedSize()
        .accessibilityElement(children: .ignore)
        .accessibilityLabel("\(energy.value) \(energy.unit) per serving")
    }

    private var swapLink: some View {
        DesignLink(value: swapRoute) {
            ChipLabel("Swap")
        }
        .accessibilityLabel("Swap \(meal.slotTitle)")
    }
}
