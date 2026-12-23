import Foundation
import FuelstrideKit

/// Invented sample data for the Fuel screen previews, decoded from fixture JSON.
enum FuelPreviewData {
    static let today = "2026-12-21"
    static let proposalId = "01936c8e-1c2a-7000-8000-000000000014"

    static let recipe: Recipe = decode(Recipe.self, from: FuelPreviewFixtures.recipe)
    static let beans: Recipe = decode(Recipe.self, from: FuelPreviewFixtures.beans)
    static let targetsResponse: NutritionTargetsResponse = decode(
        NutritionTargetsResponse.self,
        from: FuelPreviewFixtures.targets
    )
    static let plan: MealPlan = decode(MealPlan.self, from: FuelPreviewFixtures.plan)
    static let profileResponse: MeResponse = decode(MeResponse.self, from: FuelPreviewFixtures.profile)
    static let groceryList: GroceryList = decode(GroceryList.self, from: FuelPreviewFixtures.groceryList)

    static let weekSummary = FuelWeekSummary(
        mealPlanId: plan.id,
        weekStart: plan.weekStart,
        mealCount: plan.days.reduce(0) { $0 + $1.meals.count }
    )

    static let dayModel: FuelDayModel = {
        let recipes = [recipe.id: recipe, beans.id: beans]
        let todayMeals: [FuelMealCard] = {
            guard let day = plan.days.first(where: { $0.date == today }) else { return [] }
            return day.meals.enumerated().compactMap { index, meal in
                guard let recipe = recipes[meal.recipeId] else { return nil }
                return FuelMealCard(
                    id: "\(day.date)-\(index)-\(meal.slot.rawValue)-\(meal.recipeId)",
                    slot: meal.slot,
                    recipeId: meal.recipeId,
                    servings: meal.servings,
                    title: recipe.title,
                    timeMinutes: recipe.timeMin,
                    perServing: recipe.perServing,
                    tags: recipe.tags,
                    ingredients: recipe.ingredients
                )
            }
        }()
        let choices = FuelCalendar.weekDates(from: plan.weekStart).map { date in
            FuelDayChoice(
                id: date,
                weekday: FuelCalendar.weekdayShort(date),
                dayNumber: FuelCalendar.dayNumber(date),
                isToday: date == today,
                hasMeals: plan.days.contains { $0.date == date && !$0.meals.isEmpty }
            )
        }
        return FuelDayModel(
            plan: weekSummary,
            selectedDate: today,
            dayChoices: choices,
            targets: targetsResponse.targets.first,
            targetsUnavailable: false,
            meals: todayMeals,
            energyUnit: .kJ,
            tomorrowDayType: targetsResponse.targets.dropFirst().first?.dayType
        )
    }()

    static let recipeDetailModel = FuelRecipeDetailModel(recipe: recipe, energyUnit: .kJ)

    static let swapContent = FuelSwapContent(
        date: today,
        slot: .lunch,
        currentRecipeId: beans.id,
        energyUnit: .kJ,
        recipes: [
            FuelRecipeOption(
                id: recipe.id,
                title: recipe.title,
                timeMinutes: recipe.timeMin,
                energyKJ: recipe.perServing.energyKJ,
                tags: recipe.tags,
                isCurrent: false,
                ingredients: recipe.ingredients
            ),
            FuelRecipeOption(
                id: beans.id,
                title: beans.title,
                timeMinutes: beans.timeMin,
                energyKJ: beans.perServing.energyKJ,
                tags: beans.tags,
                isCurrent: true,
                ingredients: beans.ingredients
            )
        ]
    )

    static let preferences = FuelWeekPreferences(
        weekStart: plan.weekStart,
        pattern: profileResponse.profile.dietary.pattern,
        allergens: profileResponse.profile.dietary.allergens,
        dislikes: profileResponse.profile.dietary.dislikes,
        cookingSkill: profileResponse.profile.dietary.cookingSkill,
        maxWeeknightMinutes: profileResponse.profile.dietary.maxWeeknightMinutes,
        householdSize: profileResponse.profile.householdSize
    )

    static let review = FuelWeekReview(
        proposalId: proposalId,
        summary: "A balanced week with quick dinners and oats for easy breakfasts.",
        weekStart: plan.weekStart,
        plan: plan,
        days: [
            FuelReviewDay(
                id: "2026-12-21",
                dateText: "21/12/2026",
                meals: [
                    FuelReviewMeal(
                        id: "review-21-breakfast",
                        slotTitle: "Breakfast",
                        recipeTitle: recipe.title,
                        servingsText: "1 serving",
                        recipeId: recipe.id,
                        ingredients: recipe.ingredients
                    ),
                    FuelReviewMeal(
                        id: "review-21-lunch",
                        slotTitle: "Lunch",
                        recipeTitle: beans.title,
                        servingsText: "2 servings",
                        recipeId: beans.id,
                        ingredients: beans.ingredients
                    )
                ]
            ),
            FuelReviewDay(
                id: "2026-12-22",
                dateText: "22/12/2026",
                meals: [
                    FuelReviewMeal(
                        id: "review-22-dinner",
                        slotTitle: "Dinner",
                        recipeTitle: recipe.title,
                        servingsText: "1 serving",
                        recipeId: recipe.id,
                        ingredients: recipe.ingredients
                    )
                ]
            )
        ]
    )

    @MainActor
    static func home(_ state: FuelScreenState<FuelDayModel>) -> FuelViewModel {
        FuelViewModel(services: FuelPreviewServices.services, today: today, initialState: state)
    }

    @MainActor
    static func recipeDetail(
        _ state: FuelScreenState<FuelRecipeDetailModel>
    ) -> FuelRecipeDetailViewModel {
        FuelRecipeDetailViewModel(
            services: FuelPreviewServices.services,
            recipeId: recipe.id,
            servings: 2,
            energyUnit: .kJ,
            initialState: state
        )
    }

    @MainActor
    static func swap(_ state: FuelSwapState) -> FuelSwapMealViewModel {
        FuelSwapMealViewModel(
            services: FuelPreviewServices.services,
            mealPlanId: plan.id,
            date: today,
            slot: .lunch,
            currentRecipeId: beans.id,
            servings: 1,
            energyUnit: .kJ,
            initialState: state,
            initialSelection: recipe.id
        )
    }

    @MainActor
    static func generateWeek(
        _ state: FuelGenerateWeekState,
        checkMessage: String? = nil
    ) -> FuelGenerateWeekViewModel {
        FuelGenerateWeekViewModel(
            services: FuelPreviewServices.services,
            today: today,
            initialState: state,
            initialCheckMessage: checkMessage
        )
    }

    /// What a new account holds before anyone has saved their preferences.
    static var startingPreferences: FuelWeekPreferences {
        FuelWeekPreferences(
            weekStart: preferences.weekStart,
            pattern: .omnivore,
            allergens: [],
            dislikes: [],
            cookingSkill: .basic,
            maxWeeknightMinutes: 30,
            householdSize: 1,
            isStartingValues: true
        )
    }

    static var nextWeekPreferences: FuelWeekPreferences {
        FuelWeekPreferences(
            weekStart: "2026-12-28",
            pattern: preferences.pattern,
            allergens: preferences.allergens,
            dislikes: preferences.dislikes,
            cookingSkill: preferences.cookingSkill,
            maxWeeknightMinutes: preferences.maxWeeknightMinutes,
            householdSize: preferences.householdSize,
            week: .nextWeek
        )
    }

    @MainActor
    static func mealEditor(
        startingValues: Bool = false,
        saveFailure: MealPreferencesFailure? = nil
    ) -> MealPreferencesViewModel {
        let response = startingValues ? startingResponse : profileResponse
        return MealPreferencesViewModel(
            response: response,
            services: FuelPreviewServices.services.account,
            confirmations: InMemoryMealPreferencesConfirmations(),
            saveFailure: saveFailure
        )
    }

    @MainActor
    static func mealEditor(_ loadState: MealPreferencesLoadState) -> MealPreferencesViewModel {
        MealPreferencesViewModel(
            loadState: loadState,
            services: FuelPreviewServices.services.account,
            confirmations: InMemoryMealPreferencesConfirmations()
        )
    }

    /// The preview profile with the values a new account starts with.
    private static var startingResponse: MeResponse {
        let json = FuelPreviewFixtures.profile
        guard var response = try? JSONSerialization.jsonObject(with: Data(json.utf8)) as? [String: Any],
              var profile = response["profile"] as? [String: Any]
        else { return profileResponse }
        profile["dietary"] = [
            "pattern": "omnivore",
            "allergens": [String](),
            "dislikes": [String](),
            "cookingSkill": "basic",
            "maxWeeknightMinutes": 30
        ] as [String: Any]
        profile["householdSize"] = 1
        response["profile"] = profile
        guard let data = try? JSONSerialization.data(withJSONObject: response),
              let text = String(data: data, encoding: .utf8)
        else { return profileResponse }
        return decode(MeResponse.self, from: text)
    }

    @MainActor
    static func addWeek(_ state: FuelAddWeekState) -> FuelAddWeekViewModel {
        FuelAddWeekViewModel(
            services: FuelPreviewServices.services,
            plan: weekSummary,
            initialState: state
        )
    }

    private static func decode<T: Decodable>(_ type: T.Type, from json: String) -> T {
        guard let data = json.data(using: .utf8),
              let value = try? StrictJSONDecoder().decode(type, from: data)
        else {
            fatalError("Invalid Fuel preview fixture for \(type)")
        }
        return value
    }
}
