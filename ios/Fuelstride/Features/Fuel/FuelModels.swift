import Foundation
import FuelstrideKit

/// The active week shown on the Fuel home screen and added to a grocery list.
struct FuelWeekSummary: Equatable, Sendable, Identifiable {
    let mealPlanId: String
    let weekStart: String
    let mealCount: Int

    var id: String { mealPlanId }

    var title: String {
        "Week of \(FuelCalendar.displayDate(weekStart))"
    }
}

/// An accepted week the Fuel home screen can show: this week's, or a later one.
struct FuelWeekChoice: Equatable, Sendable, Identifiable {
    let id: String
    let title: String
}

/// One day in the Fuel day selector.
struct FuelDayChoice: Equatable, Sendable, Identifiable {
    let id: String
    let weekday: String
    let dayNumber: Int
    let isToday: Bool
    let hasMeals: Bool
}

/// One meal card for the selected day.
struct FuelMealCard: Equatable, Sendable, Identifiable {
    let id: String
    let slot: MealSlot
    let recipeId: String
    let servings: Double
    let title: String
    let timeMinutes: Double
    let perServing: Nutrition
    let tags: [String]
    /// What the recipe's cover art is generated from.
    var ingredients: [Ingredient]?
    var householdSize = 1

    /// The portions to cook for the household, which is what the grocery list buys.
    /// `servings` stays one person's: it is what the card and its kilojoules show.
    var cookServings: Double { servings * Double(householdSize) }

    var slotTitle: String { slot.fuelTitle }
}

/// Everything the Fuel home screen shows for one selected day.
struct FuelDayModel: Equatable, Sendable {
    let plan: FuelWeekSummary
    let selectedDate: String
    let dayChoices: [FuelDayChoice]
    let targets: NutritionTargets?
    let targetsUnavailable: Bool
    let meals: [FuelMealCard]
    let energyUnit: EnergyUnit
    /// The next day's type, for the hero's headline.
    var tomorrowDayType: DayType?
    /// There is no active training plan, so a day without training is not a rest day.
    var noPlan = false
    /// Set when the plan is for a week that has not started.
    var startsText: String?
    /// The accepted weeks; more than one puts a week switcher over the day strip.
    var weeks: [FuelWeekChoice] = []

    var statement: String {
        FuelDayStatement.text(today: targets?.dayType, tomorrow: tomorrowDayType, noPlan: noPlan)
    }

    var dateText: String { FuelCalendar.displayDate(selectedDate) }
    var dayTypeTitle: String? { targets.map { FuelCopy.dayTypeTitle($0.dayType, noPlan: noPlan) } }
    var dayTypeExplanation: String? { targets.map { FuelCopy.dayTypeExplanation($0.dayType, noPlan: noPlan) } }
}

/// Scales a recipe's ingredient quantities from its base servings.
enum FuelRecipeScaling {
    static func scale(quantity: Double, baseServings: Int, servings: Int) -> Double {
        guard baseServings > 0 else { return quantity }
        return quantity * Double(servings) / Double(baseServings)
    }

    static func amount(
        quantity: Double,
        unit: QuantityUnit,
        baseServings: Int,
        servings: Int
    ) -> String {
        let scaled = scale(quantity: quantity, baseServings: baseServings, servings: servings)
        return "\(DesignFormat.number(scaled)) \(unit.fuelUnitLabel)"
    }
}

/// An ingredient after serving scaling.
struct FuelScaledIngredient: Equatable, Sendable, Identifiable {
    let id: Int
    let name: String
    let amount: String
}

/// The recipe detail screen content.
struct FuelRecipeDetailModel: Equatable, Sendable {
    let recipe: Recipe
    let energyUnit: EnergyUnit

    var title: String { recipe.title }
    var timeText: String { FuelFormat.minutes(recipe.timeMin) }
    var baseServings: Int { recipe.servings }

    func scaledIngredients(servings: Int) -> [FuelScaledIngredient] {
        recipe.ingredients.enumerated().map { index, ingredient in
            FuelScaledIngredient(
                id: index,
                name: ingredient.name,
                amount: FuelRecipeScaling.amount(
                    quantity: ingredient.quantity,
                    unit: ingredient.unit,
                    baseServings: recipe.servings,
                    servings: servings
                )
            )
        }
    }
}

/// One recipe option in the meal swap list.
struct FuelRecipeOption: Equatable, Sendable, Identifiable {
    let id: String
    let title: String
    let timeMinutes: Double
    let energyKJ: Double
    let tags: [String]
    let isCurrent: Bool
    var ingredients: [Ingredient]?
}

/// The meal swap screen content.
struct FuelSwapContent: Equatable, Sendable {
    let date: String
    let slot: MealSlot
    let currentRecipeId: String
    let energyUnit: EnergyUnit
    let recipes: [FuelRecipeOption]

    var dateText: String { FuelCalendar.displayDate(date) }
}

/// The states of the swap-a-meal screen.
enum FuelSwapState: Equatable, Sendable {
    case loading
    case content(FuelSwapContent, isStale: Bool)
    case empty
    case saving(FuelSwapContent)
    case saved(MealPlan)
    case error(FuelScreenError)
}

/// The week preferences shown before generating a meal plan.
struct FuelWeekPreferences: Equatable, Sendable {
    let weekStart: String
    let pattern: DietaryPattern
    let allergens: [Allergen]
    let dislikes: [String]
    let cookingSkill: CookingSkill
    let maxWeeknightMinutes: Int
    let householdSize: Int
    var week: MealWeek = .thisWeek
    /// How many days of the chosen week are already over.
    var passedDays = 0
    /// Nobody has saved these yet: they are what a new account starts with.
    var isStartingValues = false

    var weekTitle: String { "Week of \(FuelCalendar.displayDate(weekStart))" }
    var passedDaysText: String? {
        switch passedDays {
        case 0: nil
        case 1: "1 day of this week has already passed."
        default: "\(passedDays) days of this week have already passed."
        }
    }
    var patternText: String { FuelCopy.dietaryPattern(pattern) }
    var allergensText: String {
        FuelCopy.listOrNone(allergens.map(FuelCopy.allergen))
    }
    var dislikesText: String { FuelCopy.listOrNone(dislikes) }
    var cookingSkillText: String { FuelCopy.cookingSkill(cookingSkill) }
    var weeknightText: String { "\(maxWeeknightMinutes) min" }
    var householdText: String { "\(householdSize)" }
}

/// One meal in the proposal review.
struct FuelReviewMeal: Equatable, Sendable, Identifiable {
    let id: String
    let slotTitle: String
    let recipeTitle: String
    let servingsText: String
    var recipeId: String?
    var ingredients: [Ingredient]?
}

/// One day in the proposal review.
struct FuelReviewDay: Equatable, Sendable, Identifiable {
    let id: String
    let dateText: String
    let meals: [FuelReviewMeal]
}

/// The proposal review content.
struct FuelWeekReview: Equatable, Sendable {
    let proposalId: String
    let summary: String
    let weekStart: String
    let plan: MealPlan
    let days: [FuelReviewDay]

    var weekTitle: String { "Week of \(FuelCalendar.displayDate(weekStart))" }
}

/// The two decisions on a meal-plan proposal.
enum FuelProposalDecision: Equatable, Sendable {
    case accept
    case reject

    var title: String {
        switch self {
        case .accept: "Accepting the week"
        case .reject: "Rejecting the proposal"
        }
    }
}

/// The states of the generate-the-week sheet.
enum FuelGenerateWeekState: Equatable, Sendable {
    case loading
    case preferences(FuelWeekPreferences, isStale: Bool)
    case generating(FuelWeekPreferences)
    case review(FuelWeekReview)
    case submitting(FuelProposalDecision, FuelWeekReview)
    case submissionFailed(FuelProposalDecision, FuelWeekReview, FuelScreenError)
    case accepted(MealPlan)
    case rejected
    case empty
    case error(FuelScreenError)
}

/// The states of the add-the-week-to-a-grocery-list sheet.
enum FuelAddWeekState: Equatable, Sendable {
    case ready(FuelWeekSummary)
    case adding(FuelWeekSummary)
    case added(GroceryList)
    case empty
    case error(FuelScreenError)
}
