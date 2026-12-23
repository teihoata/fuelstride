import Foundation
import Testing
@testable import Fuelstride
@testable import FuelstrideKit

/// A one-shot gate that lets a test observe a state while an API call is in flight.
actor FuelGate {
    private var isOpen = false
    private var didEnter = false
    private var waiter: CheckedContinuation<Void, Never>?
    private var enteredWaiter: CheckedContinuation<Void, Never>?

    func wait() async {
        if isOpen { return }
        didEnter = true
        enteredWaiter?.resume()
        enteredWaiter = nil
        await withCheckedContinuation { continuation in
            if isOpen {
                continuation.resume()
            } else {
                waiter = continuation
            }
        }
    }

    func waitUntilEntered() async {
        if didEnter { return }
        await withCheckedContinuation { continuation in
            if didEnter {
                continuation.resume()
            } else {
                enteredWaiter = continuation
            }
        }
    }

    func open() {
        isOpen = true
        waiter?.resume()
        waiter = nil
    }
}

func fuelStream<Value: Sendable>(_ result: Loadable<Value>) -> AsyncStream<Loadable<Value>> {
    AsyncStream { continuation in
        continuation.yield(.loading)
        if case .loading = result {} else {
            continuation.yield(result)
        }
        continuation.finish()
    }
}

enum FuelTestData {
    static let userId = "01936c8e-1c2a-7000-8000-000000000001"
    static let recipeId = "01936c8e-1c2a-7000-8000-000000000008"
    static let secondRecipeId = "01936c8e-1c2a-7000-8000-000000000018"
    static let planId = "01936c8e-1c2a-7000-8000-000000000009"
    static let proposalId = "01936c8e-1c2a-7000-8000-000000000014"
    static let listId = "01936c8e-1c2a-7000-8000-000000000010"
    static let jobId = "01936c8e-1c2a-7000-8000-000000000030"
    static let today = "2026-12-21"

    static let oats = Recipe(
        id: recipeId,
        title: "Overnight oats with berries",
        servings: 2,
        timeMin: 10,
        ingredients: [
            Ingredient(
                name: "Rolled oats",
                quantity: 80,
                unit: .gram,
                grams: 80,
                category: .pantry,
                foodId: "FOOD-0012"
            ),
            Ingredient(
                name: "Milk",
                quantity: 250,
                unit: .ml,
                grams: 250,
                category: .dairyEggs,
                foodId: "FOOD-0003"
            ),
            Ingredient(
                name: "Berries",
                quantity: 100,
                unit: .gram,
                grams: 100,
                category: .produce,
                foodId: nil
            )
        ],
        steps: [
            "Combine oats and milk in a jar.",
            "Chill overnight and top with berries."
        ],
        perServing: Nutrition(energyKJ: 1850, proteinG: 24, carbsG: 68, fatG: 18, fibreG: 9),
        tags: ["breakfast", "high-carb"],
        origin: .library
    )

    static let beans = Recipe(
        id: secondRecipeId,
        title: "Beans on toast",
        servings: 2,
        timeMin: 12,
        ingredients: [
            Ingredient(
                name: "Wholegrain bread",
                quantity: 4,
                unit: .each,
                grams: 160,
                category: .bakery,
                foodId: nil
            ),
            Ingredient(
                name: "Baked beans",
                quantity: 400,
                unit: .gram,
                grams: 400,
                category: .pantry,
                foodId: nil
            )
        ],
        steps: [
            "Warm the beans in a saucepan.",
            "Toast the bread and spoon the beans over it."
        ],
        perServing: Nutrition(energyKJ: 1500, proteinG: 20, carbsG: 55, fatG: 10, fibreG: 12),
        tags: ["lunch", "quick"],
        origin: .library
    )

    static let targetsResponse = NutritionTargetsResponse(
        from: "2026-12-21",
        to: "2026-12-27",
        targets: [
            NutritionTargets(
                date: "2026-12-21",
                dayType: .hard,
                energyKJ: 11500,
                proteinG: 135,
                carbsG: 420,
                fatG: 95,
                fibreG: 35,
                fluidMl: 3000
            ),
            NutritionTargets(
                date: "2026-12-22",
                dayType: .rest,
                energyKJ: 9500,
                proteinG: 130,
                carbsG: 300,
                fatG: 85,
                fibreG: 32,
                fluidMl: 2500
            )
        ]
    )

    static let mealPlan = MealPlan(
        id: planId,
        userId: userId,
        weekStart: "2026-12-21",
        status: .active,
        days: [
            MealPlanDay(
                date: "2026-12-21",
                meals: [
                    MealEntry(slot: .breakfast, recipeId: recipeId, servings: 1),
                    MealEntry(slot: .lunch, recipeId: secondRecipeId, servings: 2)
                ]
            ),
            MealPlanDay(
                date: "2026-12-22",
                meals: [
                    MealEntry(slot: .breakfast, recipeId: recipeId, servings: 1)
                ]
            ),
            MealPlanDay(date: "2026-12-23", meals: [])
        ]
    )

    static let emptyPlan = MealPlan(
        id: planId,
        userId: userId,
        weekStart: "2026-12-21",
        status: .active,
        days: [MealPlanDay(date: "2026-12-21", meals: [])]
    )

    static let profile = Profile(
        userId: userId,
        displayName: "Alex Tane",
        birthYear: 1990,
        sex: .unspecified,
        heightCm: 175,
        weightKg: 72.5,
        timeZone: "Pacific/Auckland",
        locale: "en-NZ",
        energyUnit: .kJ,
        dietary: DietaryPrefs(
            pattern: .omnivore,
            allergens: [.peanuts],
            dislikes: ["coriander"],
            cookingSkill: .confident,
            maxWeeknightMinutes: 30
        ),
        householdSize: 2,
        weeklyGroceryBudgetCents: 18000
    )

    static let meResponse = MeResponse(
        user: User(id: userId, email: "alex.tane@example.test", createdAt: "2026-12-01T08:00:00Z"),
        profile: profile
    )

    static func proposal(status: ProposalStatus = .pending) -> Proposal {
        proposal(for: mealPlan, status: status)
    }

    static func proposal(
        for plan: MealPlan,
        status: ProposalStatus = .pending,
        id: String = proposalId
    ) -> Proposal {
        let encoded = try? JSONEncoder().encode(plan)
        let payload = encoded.flatMap { try? JSONDecoder().decode(JSONValue.self, from: $0) } ?? .null
        return Proposal(
            id: id,
            userId: userId,
            kind: .mealPlan,
            payload: payload,
            summary: "A balanced week with quick dinners.",
            status: status,
            createdBy: .generator
        )
    }

    static func job(status: JobStatus, error: APIErrorDetail? = nil, result: JSONValue? = nil) -> Job {
        Job(
            id: jobId,
            kind: "meal_plan_generation",
            status: status,
            createdAt: "2026-12-20T03:00:00Z",
            startedAt: "2026-12-20T03:00:02Z",
            finishedAt: nil,
            error: error,
            result: result
        )
    }

    static let groceryList = GroceryList(
        id: listId,
        userId: userId,
        mealPlanId: planId,
        title: "Week of 21/12/2026",
        retailer: nil,
        items: []
    )
}
