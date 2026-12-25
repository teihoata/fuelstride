import Foundation
import FuelstrideKit

/// Today's targets and meals, as the Fuel tile shows them.
extension TodayViewModel {
    func buildFuel(today: String) -> TodayFuel? {
        let unit = profileEnergyUnit()
        let mealPlanDay: MealPlanDay?
        let hasMealPlan: Bool
        var startsOn: String?
        if case .content(let mealPlan, _)? = mealPlanState {
            hasMealPlan = true
            startsOn = mealPlan.weekStart > today ? mealPlan.weekStart : nil
        } else {
            hasMealPlan = false
        }
        mealPlanDay = mealDay(today)
        let meals = (mealPlanDay?.meals ?? []).map { entry in
            mealPresentation(entry, energyUnit: unit)
        }
        var mealsMessage: String?
        if meals.isEmpty {
            if let startsOn {
                mealsMessage = "Your meal plan starts \(FuelCalendar.displayDate(startsOn))."
            } else {
                mealsMessage = hasMealPlan ? "No meals planned for today." : "No meal plan yet."
            }
        }
        let targets = target(today).map { item in
            let energy = TrainingFormat.energyText(kilojoules: item.energyKJ, unit: unit)
            let parts = TodayText.valueAndUnit(energy)
            return TodayFuelTargets(
                dayTypeLabel: dayTypeLabel(item.dayType),
                energyText: energy,
                energyValue: parts.value,
                energyUnit: parts.unit,
                fibreText: "\(TrainingFormat.number(item.fibreG)) g fibre",
                fluidText: "\(Int(item.fluidMl.rounded())) ml fluid",
                proteinG: item.proteinG,
                carbsG: item.carbsG,
                fatG: item.fatG
            )
        }
        guard targets != nil || !meals.isEmpty else { return nil }
        let entries = mealPlanDay?.meals ?? []
        let hour = TodayText.hour(of: now())
        let next = TodayRules.nextMeal(among: entries.map(\.slot), hour: hour)
        let nextMealText: String? = if let next, let meal = zip(entries, meals).first(where: { $0.0.slot == next })?.1 {
            "Next: \(meal.slotLabel.lowercased()), \(meal.title)"
        } else if !meals.isEmpty {
            "No more meals today"
        } else {
            nil
        }
        return TodayFuel(targets: targets, meals: meals, mealsMessage: mealsMessage, nextMealText: nextMealText)
    }

    /// Today's meals, from whichever accepted week holds today.
    func mealDay(_ today: String) -> MealPlanDay? {
        var plans: [MealPlan] = []
        if case .content(let current, _)? = mealPlanState {
            plans.append(current)
        }
        if let nextMealPlan {
            plans.append(nextMealPlan)
        }
        // Where two weeks share a day, the later one has taken over.
        return plans.reversed().lazy.flatMap(\.days).first { $0.date == today }
    }

    private func dayTypeLabel(_ dayType: DayType) -> String {
        switch dayType {
        case .rest: hasActivePlan ? "Rest day targets" : "No plan targets"
        case .easy: "Easy day targets"
        case .hard: "Hard day targets"
        case .long: "Long day targets"
        }
    }

    private func mealPresentation(_ entry: MealEntry, energyUnit: EnergyUnit) -> TodayMeal {
        let slotLabel: String
        switch entry.slot {
        case .breakfast: slotLabel = "Breakfast"
        case .lunch: slotLabel = "Lunch"
        case .dinner: slotLabel = "Dinner"
        case .snack: slotLabel = "Snack"
        }
        let title = recipes[entry.recipeId]?.title ?? "Recipe"
        let servingsText = entry.servings == 1
            ? "1 serving"
            : "\(TrainingFormat.number(entry.servings)) servings"
        var detail = servingsText
        if let recipe = recipes[entry.recipeId] {
            let energy = recipe.perServing.energyKJ * entry.servings
            detail += " · \(TrainingFormat.energyText(kilojoules: energy, unit: energyUnit))"
        }
        return TodayMeal(
            id: "\(entry.slot.rawValue)-\(entry.recipeId)",
            slotLabel: slotLabel,
            title: title,
            detailText: detail
        )
    }
}
