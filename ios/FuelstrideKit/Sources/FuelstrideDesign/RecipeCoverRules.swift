import Foundation

/// The aisle colours from `docs/DESIGN_LANGUAGE.md` §1.4, with the same cases as the generated
/// tokens.
public enum DesignAisle: String, CaseIterable, Sendable {
    case produce
    case bakery
    case meatSeafood = "meat_seafood"
    case dairyEggs = "dairy_eggs"
    case chilled
    case frozen
    case pantry
    case drinks
    case health
    case household
    case other

    /// A plain label for aisle tabs and recipe cover summaries.
    public var label: String {
        switch self {
        case .produce: "Produce"
        case .bakery: "Bakery"
        case .meatSeafood: "Meat and seafood"
        case .dairyEggs: "Dairy and eggs"
        case .chilled: "Chilled"
        case .frozen: "Frozen"
        case .pantry: "Pantry"
        case .drinks: "Drinks"
        case .health: "Health"
        case .household: "Household"
        case .other: "Other"
        }
    }

    /// The generated light and dark colours for this aisle.
    public var color: GeneratedTokens.DataColor {
        switch self {
        case .produce: GeneratedTokens.Aisles.produce
        case .bakery: GeneratedTokens.Aisles.bakery
        case .meatSeafood: GeneratedTokens.Aisles.meatSeafood
        case .dairyEggs: GeneratedTokens.Aisles.dairyEggs
        case .chilled: GeneratedTokens.Aisles.chilled
        case .frozen: GeneratedTokens.Aisles.frozen
        case .pantry: GeneratedTokens.Aisles.pantry
        case .drinks: GeneratedTokens.Aisles.drinks
        case .health: GeneratedTokens.Aisles.health
        case .household: GeneratedTokens.Aisles.household
        case .other: GeneratedTokens.Aisles.other
        }
    }

    /// The light or dark tone of this aisle colour.
    public func argb(isDark: Bool) -> UInt32 {
        color.argb(isDark: isDark)
    }
}

/// The three generated recipe cover layouts.
public enum RecipeCoverLayout: String, CaseIterable, Sendable {
    /// Stacked arcs rising from the bottom edge.
    case arcs
    /// Two overlapping circles, with the second multiplied over the first.
    case circles
    /// Diagonal bands across the cover.
    case bands
}

/// One ingredient's aisle and weight, used only to choose a recipe cover's three colours.
public struct RecipeCoverIngredient: Equatable, Sendable {
    public let aisle: DesignAisle
    public let grams: Int

    public init(aisle: DesignAisle, grams: Int) {
        self.aisle = aisle
        self.grams = grams
    }
}

/// The deterministic cover art for a recipe: a layout and three aisle colours.
public struct RecipeCoverArt: Equatable, Sendable {
    public let layout: RecipeCoverLayout
    /// The three aisle colours, in drawing order.
    public let aisles: [DesignAisle]

    /// The light or dark packed colour values, in drawing order.
    public func argb(isDark: Bool) -> [UInt32] {
        aisles.map { $0.argb(isDark: isDark) }
    }
}

/// The shared recipe cover art rules from `docs/DESIGN_LANGUAGE.md` §8.
///
/// ```
/// Rules (Android must match these exactly):
/// 1. Stable id hash: 32-bit FNV-1a over the recipe id's UTF-8 bytes.
///    hash = 2166136261; for each byte: hash = (hash XOR byte) * 16777619 mod 2^32 (wrapping).
///    Layout = hash mod 3, in order: 0 = arcs, 1 = circles, 2 = bands.
/// 2. Colour order: sort ingredients by grams descending; break ties by aisle raw value
///    ascending (String.compare / lexicographic UTF-8 bytes). Walk the sorted list taking the
///    first occurrence of each aisle until there are three. If fewer than three distinct aisles
///    exist, append the remaining aisles in DesignAisle.allCases order
///    (produce, bakery, meat_seafood, dairy_eggs, chilled, frozen, pantry, drinks, health,
///    household, other) until there are three.
/// 3. Drawing on a square of side S, colours [c0, c1, c2] (the bright dark-scheme aisle tones in both schemes):
///    arcs:   background c0; circle centre (0.5S, 1.10S) radius 0.77S colour c1;
///            circle same centre radius 0.50S colour c2; circle same centre radius 0.25S c0.
///    circles: background c2; circle centre (0.32S, 0.39S) radius 0.357S colour c0;
///            circle centre (0.73S, 0.66S) radius 0.357S colour c1, multiplied over the first.
///    bands:  background c0; polygon (-0.09S, 0.625S) (0.625S, -0.09S) (1.018S, -0.09S)
///            (-0.09S, 1.018S) colour c1; polygon (0.268S, 1.089S) (1.089S, 0.268S)
///            (1.089S, 0.661S) (0.661S, 1.089S) colour c2.
/// ```
public enum RecipeCoverRules {
    /// The 32-bit FNV-1a hash of a recipe id.
    public static func stableHash(_ recipeID: String) -> UInt32 {
        var hash: UInt32 = 2_166_136_261
        for byte in recipeID.utf8 {
            hash ^= UInt32(byte)
            hash = hash &* 16_777_619
        }
        return hash
    }

    /// The layout chosen for a recipe id.
    public static func layout(recipeID: String) -> RecipeCoverLayout {
        switch stableHash(recipeID) % 3 {
        case 0: .arcs
        case 1: .circles
        default: .bands
        }
    }

    /// The three aisle colours chosen from the recipe's ingredients.
    public static func aisles(ingredients: [RecipeCoverIngredient]) -> [DesignAisle] {
        let sorted = ingredients.sorted { first, second in
            if first.grams != second.grams {
                return first.grams > second.grams
            }
            return first.aisle.rawValue < second.aisle.rawValue
        }
        var chosen: [DesignAisle] = []
        for ingredient in sorted where !chosen.contains(ingredient.aisle) {
            chosen.append(ingredient.aisle)
            if chosen.count == 3 {
                return chosen
            }
        }
        for aisle in DesignAisle.allCases where !chosen.contains(aisle) {
            chosen.append(aisle)
            if chosen.count == 3 {
                break
            }
        }
        return chosen
    }

    /// The complete cover art for a recipe.
    public static func art(recipeID: String, ingredients: [RecipeCoverIngredient]) -> RecipeCoverArt {
        RecipeCoverArt(layout: layout(recipeID: recipeID), aisles: aisles(ingredients: ingredients))
    }
}
