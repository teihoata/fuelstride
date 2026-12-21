import Foundation
@testable import Fuelstride
@testable import FuelstrideKit

extension FuelTestData {
    static let weekSummary = FuelWeekSummary(
        mealPlanId: planId,
        weekStart: "2026-12-21",
        mealCount: 3
    )

    static let weekPreferences = FuelWeekPreferences(
        weekStart: "2026-12-21",
        pattern: .omnivore,
        allergens: [.peanuts],
        dislikes: ["coriander"],
        cookingSkill: .confident,
        maxWeeknightMinutes: 30,
        householdSize: 2
    )

    static func review() -> FuelWeekReview {
        FuelWeekReview(
            proposalId: proposalId,
            summary: "A balanced week with quick dinners.",
            weekStart: "2026-12-21",
            plan: mealPlan,
            days: [
                FuelReviewDay(
                    id: "2026-12-21",
                    dateText: "21/12/2026",
                    meals: [
                        FuelReviewMeal(
                            id: "a",
                            slotTitle: "Breakfast",
                            recipeTitle: "Overnight oats with berries",
                            servingsText: "1 serving"
                        )
                    ]
                )
            ]
        )
    }

    static func dayModel(stale: Bool = false) -> FuelDayModel {
        FuelDayModel(
            plan: weekSummary,
            selectedDate: "2026-12-21",
            dayChoices: [
                FuelDayChoice(
                    id: "2026-12-21",
                    weekday: "Mon",
                    dayNumber: 21,
                    isToday: true,
                    hasMeals: true
                )
            ],
            targets: targetsResponse.targets.first,
            targetsUnavailable: false,
            meals: [
                FuelMealCard(
                    id: "2026-12-21-0-breakfast-\(recipeId)",
                    slot: .breakfast,
                    recipeId: recipeId,
                    servings: 1,
                    title: oats.title,
                    timeMinutes: oats.timeMin,
                    perServing: oats.perServing,
                    tags: oats.tags
                )
            ],
            energyUnit: .kJ
        )
    }

    static let swapContent = FuelSwapContent(
        date: "2026-12-21",
        slot: .lunch,
        currentRecipeId: secondRecipeId,
        energyUnit: .kJ,
        recipes: [
            FuelRecipeOption(
                id: recipeId,
                title: oats.title,
                timeMinutes: oats.timeMin,
                energyKJ: oats.perServing.energyKJ,
                tags: oats.tags,
                isCurrent: false
            ),
            FuelRecipeOption(
                id: secondRecipeId,
                title: beans.title,
                timeMinutes: beans.timeMin,
                energyKJ: beans.perServing.energyKJ,
                tags: beans.tags,
                isCurrent: true
            )
        ]
    )
}
