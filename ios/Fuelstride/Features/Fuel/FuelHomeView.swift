import FuelstrideDesign
import FuelstrideKit
import SwiftUI

/// Navigation destinations inside the Fuel tab.
enum FuelRoute: Hashable {
    case recipe(FuelRecipeRoute)
    case swap(FuelSwapRoute)
}

/// Route to one recipe's detail screen.
struct FuelRecipeRoute: Hashable {
    let recipeId: String
    let servings: Double
    let energyUnit: EnergyUnit
}

/// Route to the swap screen for one meal.
struct FuelSwapRoute: Hashable {
    let mealPlanId: String
    let date: String
    let slot: MealSlot
    let currentRecipeId: String
    let servings: Double
    let energyUnit: EnergyUnit
}

/// The Fuel home screen: day selector, targets, meals and the week's actions.
struct FuelHomeView: View {
    let model: FuelViewModel

    @State private var isShowingGenerate = false
    @State private var addWeekPlan: FuelWeekSummary?

    var body: some View {
        Screen {
            switch model.state {
            case .loading:
                FuelLoadingSection(label: "Loading your fuel")
            case .content(let day, let isStale):
                content(day: day, isStale: isStale)
            case .empty:
                emptyState
            case .error(let error):
                FuelErrorView(error: error) {
                    Task { await model.load() }
                }
            }
        }
        .navigationTitle("Fuel")
        .task { await model.loadIfNeeded() }
        .sheet(isPresented: $isShowingGenerate) {
            FuelGenerateWeekSheet(
                services: model.services,
                onClose: { isShowingGenerate = false },
                onChanged: { Task { await model.load() } }
            )
        }
        .sheet(item: $addWeekPlan) { plan in
            FuelAddWeekSheet(
                services: model.services,
                plan: plan,
                onClose: { addWeekPlan = nil },
                onChanged: { Task { await model.load() } }
            )
        }
        .navigationDestination(for: FuelRoute.self) { route in
            destination(for: route)
        }
    }

    @ViewBuilder
    private var emptyState: some View {
        EmptyState(
            title: "No meal plan yet",
            message: "Generate a week of meals to see daily targets and recipe cards.",
            systemImage: .fuel,
            actionTitle: "Generate the week"
        ) {
            isShowingGenerate = true
        }
    }

    @ViewBuilder
    private func content(day: FuelDayModel, isStale: Bool) -> some View {
        if isStale {
            FuelStaleBanner()
        }
        dayStrip(day)
        FuelTargetsSection(
            targets: day.targets,
            unavailable: day.targetsUnavailable,
            energyUnit: day.energyUnit,
            dayTypeTitle: day.dayTypeTitle,
            dayTypeExplanation: day.dayTypeExplanation,
            dateText: day.dateText
        ) {
            Task { await model.load() }
        }
        mealsSection(day)
        weekActions(day)
    }

    private func dayStrip(_ day: FuelDayModel) -> some View {
        let days = day.dayChoices.map { choice in
            WeekDay(
                id: choice.id,
                weekday: choice.weekday,
                dayNumber: choice.dayNumber,
                isToday: choice.isToday,
                marker: choice.hasMeals ? .planned : .none
            )
        }
        return WeekStrip(days: days, selectedID: day.selectedDate) { date in
            Task { await model.selectDay(date) }
        }
    }

    @ViewBuilder
    private func mealsSection(_ day: FuelDayModel) -> some View {
        FuelSectionHeader(title: "Meals")
        if day.meals.isEmpty {
            Banner(
                "No meals planned",
                message: "There are no meals planned for this day.",
                kind: .info
            )
        } else {
            VStack(alignment: .leading, spacing: GeneratedTokens.Spacing.lg) {
                ForEach(day.meals) { meal in
                    mealSection(meal: meal, day: day)
                }
            }
        }
    }

    private func mealSection(meal: FuelMealCard, day: FuelDayModel) -> some View {
        let recipeRoute = FuelRecipeRoute(
            recipeId: meal.recipeId,
            servings: meal.servings,
            energyUnit: day.energyUnit
        )
        let swapRoute = FuelSwapRoute(
            mealPlanId: day.plan.mealPlanId,
            date: day.selectedDate,
            slot: meal.slot,
            currentRecipeId: meal.recipeId,
            servings: meal.servings,
            energyUnit: day.energyUnit
        )
        return VStack(alignment: .leading, spacing: GeneratedTokens.Spacing.xs) {
            NavigationLink(value: FuelRoute.recipe(recipeRoute)) {
                FuelMealCardView(meal: meal, energyUnit: day.energyUnit)
            }
            .buttonStyle(PressedButtonStyle())
            NavigationLink(value: FuelRoute.swap(swapRoute)) {
                HStack(spacing: GeneratedTokens.Spacing.xs) {
                    Icon(.refresh, size: 16, colorRole: .primary)
                    Text("Swap this meal", role: .labelLarge, colorRole: .primary)
                }
                .frame(minHeight: 44)
                .padding(.horizontal, GeneratedTokens.Spacing.sm)
                .contentShape(Rectangle())
            }
            .buttonStyle(PressedButtonStyle())
            .accessibilityLabel("Swap \(meal.slotTitle)")
        }
    }

    @ViewBuilder
    private func weekActions(_ day: FuelDayModel) -> some View {
        VStack(alignment: .leading, spacing: GeneratedTokens.Spacing.sm) {
            Button("Add the week to a grocery list", variant: .tonal, fillsWidth: true) {
                addWeekPlan = day.plan
            }
            Button("Generate a new week", variant: .outlined, fillsWidth: true) {
                isShowingGenerate = true
            }
        }
    }

    @ViewBuilder
    private func destination(for route: FuelRoute) -> some View {
        switch route {
        case .recipe(let recipeRoute):
            FuelRecipeDetailView(
                services: model.services,
                recipeId: recipeRoute.recipeId,
                servings: recipeRoute.servings,
                energyUnit: recipeRoute.energyUnit
            )
        case .swap(let swapRoute):
            FuelSwapMealView(
                services: model.services,
                mealPlanId: swapRoute.mealPlanId,
                date: swapRoute.date,
                slot: swapRoute.slot,
                currentRecipeId: swapRoute.currentRecipeId,
                servings: swapRoute.servings,
                energyUnit: swapRoute.energyUnit
            ) {
                Task { await model.load() }
            }
        }
    }
}

/// One meal card: slot, servings, recipe title, time, energy and tags.
struct FuelMealCardView: View {
    let meal: FuelMealCard
    let energyUnit: EnergyUnit

    private var energy: FuelMeasure {
        FuelFormat.energy(meal.perServing.energyKJ, unit: energyUnit)
    }

    var body: some View {
        Card {
            VStack(alignment: .leading, spacing: GeneratedTokens.Spacing.sm) {
                HStack(alignment: .firstTextBaseline) {
                    Text(meal.slotTitle, role: .labelLarge, colorRole: .onSurfaceVariant)
                    Spacer(minLength: GeneratedTokens.Spacing.sm)
                    Text(FuelFormat.servings(meal.servings), role: .labelMedium, colorRole: .onSurfaceVariant)
                }
                Text(meal.title, role: .titleMedium)
                HStack(spacing: GeneratedTokens.Spacing.md) {
                    HStack(spacing: GeneratedTokens.Spacing.xs) {
                        Icon(.time, size: 16, colorRole: .onSurfaceVariant)
                        Text(FuelFormat.minutes(meal.timeMinutes), role: .bodySmall, colorRole: .onSurfaceVariant)
                    }
                    HStack(spacing: GeneratedTokens.Spacing.xs) {
                        Icon(.energy, size: 16, colorRole: .tertiary)
                        Text(
                            "\(energy.value) \(energy.unit) per serving",
                            role: .bodySmall,
                            colorRole: .onSurfaceVariant,
                            monospacedDigits: true
                        )
                    }
                }
                if !meal.tags.isEmpty {
                    Text(meal.tags.joined(separator: " · "), role: .labelSmall, colorRole: .onSurfaceVariant)
                }
            }
        }
    }
}

/// The targets card, day-type explanation and nutrition metric tiles.
struct FuelTargetsSection: View {
    let targets: NutritionTargets?
    let unavailable: Bool
    let energyUnit: EnergyUnit
    let dayTypeTitle: String?
    let dayTypeExplanation: String?
    let dateText: String
    let onRetry: () -> Void

    var body: some View {
        VStack(alignment: .leading, spacing: GeneratedTokens.Spacing.md) {
            HStack(alignment: .firstTextBaseline) {
                FuelSectionHeader(title: "Targets")
                Spacer(minLength: GeneratedTokens.Spacing.sm)
                Text(dateText, role: .labelLarge, colorRole: .onSurfaceVariant)
            }
            if let targets {
                explanationCard
                metricGrid(targets)
            } else if unavailable {
                Banner(
                    "Targets unavailable",
                    message: "Nutrition targets couldn't be loaded right now. Your meals are still here.",
                    kind: .warning,
                    actionTitle: "Try again",
                    action: onRetry
                )
            } else {
                Banner(
                    "No targets for this day",
                    message: "There is no training day type set for this date.",
                    kind: .info
                )
            }
        }
    }

    private var explanationCard: some View {
        Card {
            VStack(alignment: .leading, spacing: GeneratedTokens.Spacing.xs) {
                Text(dayTypeTitle ?? "Targets", role: .titleMedium)
                if let dayTypeExplanation {
                    Text(dayTypeExplanation, role: .bodyMedium, colorRole: .onSurfaceVariant)
                }
            }
        }
    }

    private func metricGrid(_ targets: NutritionTargets) -> some View {
        let energy = FuelFormat.energy(targets.energyKJ, unit: energyUnit)
        let protein = FuelFormat.grams(targets.proteinG)
        let carbs = FuelFormat.grams(targets.carbsG)
        let fat = FuelFormat.grams(targets.fatG)
        let fibre = FuelFormat.grams(targets.fibreG)
        let fluid = FuelFormat.fluid(targets.fluidMl)
        return LazyVGrid(
            columns: [GridItem(.adaptive(minimum: 150), spacing: GeneratedTokens.Spacing.sm)],
            alignment: .leading,
            spacing: GeneratedTokens.Spacing.sm
        ) {
            MetricTile("Energy", value: energy.value, unit: energy.unit, systemImage: .energy, colorRole: .tertiary)
            MetricTile("Protein", value: protein.value, unit: protein.unit, systemImage: .protein, colorRole: .primary)
            MetricTile("Carbohydrate", value: carbs.value, unit: carbs.unit, systemImage: .carbs, colorRole: .secondary)
            MetricTile("Fat", value: fat.value, unit: fat.unit, systemImage: .fat, colorRole: .tertiary)
            MetricTile("Fibre", value: fibre.value, unit: fibre.unit, systemImage: .fibre, colorRole: .primary)
            MetricTile("Fluid", value: fluid.value, unit: fluid.unit, systemImage: .fluid, colorRole: .secondary)
        }
    }
}
