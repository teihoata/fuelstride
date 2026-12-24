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

/// The Fuel home screen: the week, the day's headline and targets on the field, then the meals.
struct FuelHomeView: View {
    let model: FuelViewModel

    @State private var isShowingGenerate = false
    @State private var addWeekPlan: FuelWeekSummary?

    var body: some View {
        screen
            .energy(.fuel)
            .fuelNavigation("Fuel", overHero: showsHero)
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

    private var showsHero: Bool {
        switch model.state {
        case .loading, .content: true
        case .empty, .error: false
        }
    }

    @ViewBuilder
    private var screen: some View {
        switch model.state {
        case .loading:
            Screen {
                FuelHomeSkeleton()
            } content: {
                FuelLoadingSection(label: "Loading your meals")
            }
        case .content(let day, _):
            contentScreen(day: day)
        case .empty:
            Screen {
                if let failure = model.refreshFailure {
                    RefreshNotice(failure: failure) {
                        Task { await model.load() }
                    }
                }
                EmptyState(
                    title: "No meal plan yet",
                    message: "Generate a week of meals to see daily targets and recipe cards.",
                    systemImage: .fuel,
                    actionTitle: "Generate the week"
                ) {
                    isShowingGenerate = true
                }
            }
        case .error(let error):
            Screen {
                FuelErrorView(error: error) {
                    Task { await model.load() }
                }
            }
        }
    }

    private func contentScreen(day: FuelDayModel) -> some View {
        Screen {
            FuelHero(
                day: day,
                onSelectDay: { date in Task { await model.selectDay(date) } },
                onSelectWeek: { id in Task { await model.selectWeek(id) } },
                onRetry: { Task { await model.load() } }
            )
        } content: {
            FuelTargetsSection(day: day)
            mealsSection(day)
            Button("Generate a new week", variant: .tonal, fillsWidth: true) {
                isShowingGenerate = true
            }
        }
        .safeAreaInset(edge: .bottom, spacing: 0) {
            VStack(alignment: .trailing, spacing: GeneratedTokens.Spacing.sm) {
                if let failure = model.refreshFailure {
                    RefreshNotice(failure: failure) {
                        Task { await model.load() }
                    }
                }
                ActionCluster {
                    Button("Add week to grocery list", variant: .filled) {
                        addWeekPlan = day.plan
                    }
                }
            }
            .frame(maxWidth: .infinity, alignment: .trailing)
            .padding(.horizontal, GeneratedTokens.Spacing.screenGutter)
            .padding(.bottom, GeneratedTokens.Spacing.sm)
        }
    }

    @ViewBuilder
    private func mealsSection(_ day: FuelDayModel) -> some View {
        FuelSectionHeader(title: "Meals")
        if day.meals.isEmpty {
            Text("No meals are planned for this day.", role: .bodyLarge, colorRole: .onSurfaceVariant)
        } else {
            VStack(alignment: .leading, spacing: GeneratedTokens.Spacing.md) {
                ForEach(day.meals) { meal in
                    FuelMealCardView(meal: meal, day: day)
                }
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
