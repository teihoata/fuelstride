import Foundation
import FuelstrideKit

/// A formatted value and its unit, for a metric tile.
struct FuelMeasure: Equatable, Sendable {
    let value: String
    let unit: String
}

/// Plain formatting for Fuel values.
enum FuelFormat {
    static func energy(_ kilojoules: Double, unit: EnergyUnit) -> FuelMeasure {
        let suffix = unit == .kJ ? " kJ" : " kcal"
        if let formatted = try? Formatters.formatEnergy(kilojoules: kilojoules, unit: unit),
           formatted.hasSuffix(suffix) {
            let value = String(formatted.dropLast(suffix.count))
            return FuelMeasure(value: value, unit: unit == .kJ ? "kJ" : "kcal")
        }
        return FuelMeasure(value: DesignFormat.number(kilojoules), unit: unit == .kJ ? "kJ" : "kcal")
    }

    /// The number to show for an energy stored in kilojoules.
    static func displayEnergy(_ kilojoules: Double, unit: EnergyUnit) -> Double {
        unit == .kJ ? kilojoules : kilojoules / Formatters.kilojoulesPerKilocalorie
    }

    static func grams(_ value: Double) -> FuelMeasure {
        FuelMeasure(value: DesignFormat.number(value), unit: "g")
    }

    static func fluid(_ millilitres: Double) -> FuelMeasure {
        let parts = Formatters.formatFluid(millilitres: millilitres).split(separator: " ")
        return FuelMeasure(value: String(parts.first ?? ""), unit: String(parts.last ?? ""))
    }

    static func minutes(_ value: Double) -> String {
        "\(DesignFormat.number(value)) min"
    }

    static func servings(_ value: Double) -> String {
        let amount = DesignFormat.number(value)
        return value == 1 ? "\(amount) serving" : "\(amount) servings"
    }
}

/// Plain copy for Fuel labels and explanations.
enum FuelCopy {
    /// Which weight the server works the targets from.
    static let weightUsed = "Uses your recent synced weight, or your profile weight if there is none."

    static func dayTypeTitle(_ dayType: DayType, noPlan: Bool = false) -> String {
        switch dayType {
        case .rest: noPlan ? "No plan" : "Rest day"
        case .easy: "Easy day"
        case .hard: "Hard day"
        case .long: "Long day"
        }
    }

    static func dayTypeExplanation(_ dayType: DayType, noPlan: Bool = false) -> String {
        switch dayType {
        case .rest:
            noPlan
                ? "These are your base targets: resting energy, daily activity and any weight goal, "
                    + "with no training added."
                : "Meals are sized for a day without training. Carbohydrate is lower and protein stays steady."
        case .easy:
            "Meals are sized for an easy session, with a little more carbohydrate than a rest day."
        case .hard:
            "Meals are sized for a hard session. Carbohydrate is higher to fuel the work."
        case .long:
            "Meals are sized for a long session. Carbohydrate is higher and fluid matters more."
        }
    }

    static func dietaryPattern(_ pattern: DietaryPattern) -> String {
        switch pattern {
        case .omnivore: "Omnivore"
        case .vegetarian: "Vegetarian"
        case .vegan: "Vegan"
        case .pescatarian: "Pescatarian"
        }
    }

    static func cookingSkill(_ skill: CookingSkill) -> String {
        switch skill {
        case .basic: "Basic"
        case .confident: "Confident"
        case .advanced: "Advanced"
        }
    }

    // swiftlint:disable:next cyclomatic_complexity
    static func allergen(_ allergen: Allergen) -> String {
        switch allergen {
        case .gluten: "Gluten"
        case .crustaceans: "Crustaceans"
        case .egg: "Egg"
        case .fish: "Fish"
        case .peanuts: "Peanuts"
        case .soybeans: "Soybeans"
        case .milk: "Milk"
        case .treeNuts: "Tree nuts"
        case .sesame: "Sesame"
        case .lupin: "Lupin"
        case .molluscs: "Molluscs"
        case .sulphites: "Sulphites"
        }
    }

    static func listOrNone(_ values: [String]) -> String {
        values.isEmpty ? "None" : values.joined(separator: ", ")
    }
}

extension MealSlot {
    var fuelTitle: String {
        switch self {
        case .breakfast: "Breakfast"
        case .lunch: "Lunch"
        case .dinner: "Dinner"
        case .snack: "Snack"
        }
    }
}

extension QuantityUnit {
    var fuelUnitLabel: String {
        switch self {
        case .gram: "g"
        case .ml: "ml"
        case .each: "each"
        case .tsp: "tsp"
        case .tbsp: "tbsp"
        case .cup: "cup"
        }
    }
}
